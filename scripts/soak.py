"""Exercise actual elapsed-time persistence in fresh Node processes until deadline."""
import datetime,os,subprocess,tempfile,time,sys
deadline=datetime.datetime.fromisoformat(sys.argv[1]).timestamp()
if not 0<deadline-time.time()<=10800: raise ValueError('Provide a deadline within three hours')
with tempfile.TemporaryDirectory(prefix='spendly-soak-',dir='/private/tmp') as work:
    tick=time.time()
    n=0
    while tick+12<deadline:
        time.sleep(max(0,tick-time.time()))
        if time.time()+12>=deadline:break
        env=dict(os.environ,SPENDLY_SOAK=work+'/test.db',SPENDLY_STEP=str(n))
        run=subprocess.run(['node_modules/.bin/vitest','run','src/domain/soak.test.ts','--maxWorkers=1'],capture_output=True,env=env,timeout=10)
        if run.returncode:
            sys.stdout.buffer.write(run.stdout+run.stderr)
            sys.exit(run.returncode)
        n+=1
        print(datetime.datetime.now(),'durable receipts',n,flush=True)
        tick+=120
