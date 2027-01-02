"""Security and migration regression tests. Uses isolated temporary SQLite only."""
import copy, json, sqlite3, tempfile, threading, unittest, http.client
from datetime import timedelta
from types import SimpleNamespace
import server

class Regression(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();server.DB=self.tmp.name+'/test.sqlite';server.init();self.db=sqlite3.connect(server.DB)
        self.handler=SimpleNamespace(headers={});self.call('register',{'user':'test_user','password':'test-password-123'});self.handler.headers={'Cookie':self.handler.cookie.split(';')[0]}
    def tearDown(self): self.db.close();self.tmp.cleanup()
    def call(self,op,d=None):
        with self.db: return server.route(self.handler,self.db,op,d or {})
    def state(self):
        key=server.today().isoformat();y=(server.today()-timedelta(days=1)).isoformat()
        return {'habits':[{'id':'h1','name':'Kitob','start':y,'goal':1,'unit':'marta','days':list(range(7)), 'log':{key:1},'rules':[{'from':y,'goal':1,'unit':'marta','days':list(range(7))}]}],'tasks':[],'privacy':{k:'private' for k in ('habits','tasks','garden','stats')},'selected':[],'items':[],'ice':0,'frozen':[],'earned':[],'coins':999999}
    def save(self,s,write=''):
        r=self.call('save',{'owner':'test_user','state':s,'writeId':write});s.update(r['economy']);s['revision']=r['revision'];return r
    def test_balance_idempotency(self):
        s=self.state();r=self.save(s,'first');self.assertEqual(r['economy']['coins'],60);before=r['revision'];s['revision']=0;r=self.save(s,'first');self.assertEqual(r['revision'],before);self.assertEqual(r['economy']['coins'],60);r=self.save(s,'second');self.assertEqual(r['economy']['coins'],60)
    def test_invalid_purchase_and_revision(self):
        s=self.state();self.save(s);s['items']=[5];self.assertRaisesRegex(ValueError,'Tangalar yetarli',self.save,s);s['items']=[];s['revision']=0;self.assertRaisesRegex(ValueError,'Boshqa qurilmada',self.save,s)
    def test_historical_goals(self):
        s=self.state();self.save(s);h=s['habits'][0];key=server.today().isoformat();tom=(server.today()+timedelta(days=1)).isoformat();h['goal']=2;h['rules'].append({'from':tom,'goal':2,'unit':'marta','days':list(range(7))});self.save(s);self.assertTrue(server.done(h,key));h['rules'][0]['goal']=9;self.assertRaisesRegex(ValueError,'tarixi',self.save,s)
    def test_flexible_habits(self):
        s=self.state();h=s["habits"][0];start=(server.today()-timedelta(days=6)).isoformat()
        h.update(start=start,mode="quota",interval=7,times=3,log={})
        h["rules"]=[{"from":start,"goal":1,"unit":"marta","days":list(range(7)),"mode":"quota","interval":7,"times":3}]
        keys=[(server.today()-timedelta(days=i)).isoformat() for i in (5,4,3)]
        self.assertTrue(server.eligible(h,keys[0]));self.assertFalse(server.due(h,keys[0]));self.assertTrue(server.due(h,server.today().isoformat()))
        h["log"]={k:1 for k in keys};self.assertEqual(server.quota_count(h,server.today().isoformat()),3);self.assertFalse(server.due(h,server.today().isoformat()))
        self.save(s);del h["log"][keys[0]];h["skips"]={keys[0]:True};self.save(s);self.assertFalse(server.done(h,keys[0]));self.assertTrue(server.due(h,server.today().isoformat()))
        h["times"]=8;self.assertRaisesRegex(ValueError,"Davriy",self.save,s)
    def test_limit_habit_zero_and_history(self):
        s=self.state();h=s["habits"][0];key=server.today().isoformat();h.update(goal=0,direction="max",log={},color="purple",description="Limit",pinned=True)
        h["rules"]=[{"from":h["start"],"goal":0,"unit":"marta","days":list(range(7)),"direction":"max"}]
        self.assertFalse(server.done(h,key));r=self.save(s);self.assertEqual(r["economy"]["coins"],0)
        h["log"][key]=0;self.assertTrue(server.done(h,key));r=self.save(s);self.assertEqual(r["economy"]["coins"],60)
        h["log"][key]=1;self.assertFalse(server.done(h,key));self.save(s)
        h["direction"]="wrong";self.assertRaisesRegex(ValueError,"Maqsad turi",self.save,s)
    def test_schema(self):
        self.assertRaises(ValueError,self.save,{'coins':100})
    def test_private_note_block_report(self):
        s=self.state();s['privacy']['habits']='all';s['habits'][0]['notes']={server.today().isoformat():'secret'};self.save(s);h1=self.handler;self.handler=SimpleNamespace(headers={});self.call('register',{'user':'second_user','password':'test-password-123'});self.handler.headers={'Cookie':self.handler.cookie.split(';')[0]};v=self.call('view',{'user':'test_user'});self.assertNotIn('secret',json.dumps(v));self.handler=h1;self.call('post',{'body':'Hello','scope':'all'});self.handler=SimpleNamespace(headers={'Cookie':self.db.execute("select 'odat='||token from sessions where name='second_user'").fetchone()[0]});posts=self.call('network')['posts'];self.call('report',{'id':posts[0][0],'reason':'spam'});self.assertEqual(self.db.execute('select count(*) from reports').fetchone()[0],1);self.call('block',{'user':'test_user'});self.assertEqual(self.call('network')['posts'],[]);self.assertEqual(self.call('view',{'user':'test_user'}),{})
    def test_recovery_delete(self):
        code=self.call('recovery')['code'];self.call('reset',{'user':'test_user','code':code,'password':'new-password-123'});self.assertEqual(self.call('session')['me'],'');self.call('login',{'user':'test_user','password':'new-password-123'});self.handler.headers={'Cookie':self.handler.cookie.split(';')[0]};self.call('deleteAccount',{'password':'new-password-123'});self.assertEqual(self.call('session')['me'],'');self.assertEqual(self.db.execute('select count(*) from users').fetchone()[0],0)
    def test_live_http(self):
        httpd=server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler);thread=threading.Thread(target=httpd.serve_forever,daemon=True);thread.start()
        try:
            c=http.client.HTTPConnection('127.0.0.1',httpd.server_port);c.request('GET','/apk-release.json');r=c.getresponse();self.assertEqual(r.status,200);self.assertEqual(json.loads(r.read())['version'],'1.2.2');c.close()
            c=http.client.HTTPConnection('127.0.0.1',httpd.server_port);c.request('POST','/api/session','{}',{'Content-Type':'application/json','Origin':'https://invalid.example'});r=c.getresponse();self.assertEqual(r.status,400);r.read();c.close()
        finally:httpd.shutdown();httpd.server_close();thread.join()

if __name__=='__main__':unittest.main(verbosity=2)
