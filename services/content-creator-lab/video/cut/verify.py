import studio, tempfile, threading, http.server, functools, shutil, subprocess
from pathlib import Path

with tempfile.TemporaryDirectory() as d:
    folder=Path(d)
    studio.home=folder
    studio.host='localhost'
    src=folder/'sample.mp4'
    studio.run([studio.ff,'-v','error','-f','lavfi','-i','testsrc2=size=320x180:rate=25','-f','lavfi','-i','anullsrc','-t','5',str(src)],folder)
    assert studio.canonical('https://youtu.be/abcdefghijk?t=20').endswith('v=abcdefghijk')
    client=studio.app.test_client()
    def post(route,**kwargs):
        return client.post(studio.base+'/'+route,headers={'Origin':'http://localhost'},**kwargs)
    assert post('youtube',json={'url':'https://example.org'}).status_code==400
    data=post('local?ext=mp4',data=src.read_bytes()).get_json()
    assert data['total']==5,data
    assert client.get(studio.base+'/media/'+data['key'],headers={'Range':'bytes=0-99'}).status_code==206
    assert post('export',json=dict(key=data['key'],rows=[[3,2,'bad']])).status_code==400
    frames=post('frames',json={'key':data['key'],'step':30}).get_json()
    assert frames['count']==1 and (Path(frames['folder'])/'000000s.jpg').is_file()
    assert post('frames',json={'key':data['key'],'step':0}).status_code==400
    rows=[[0,1.8,'One'],[1.8,3.6,'Two'],[3.6,5,'Three'],[1.2,3.6,'custom']]
    result=post('export',json=dict(key=data['key'],rows=rows)).get_json()
    print(result)
    for f,(a,b,n) in zip(sorted(Path(result['folder']).glob('*.mp4')),rows,strict=True):
        assert abs(studio.duration(f)-(b-a))<.06
        studio.run([studio.ff,'-v','error','-i',str(f),'-map','0:a','-map','0:v','-f','null','-'],folder)
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=d))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    studio.canonical=lambda url:f'http://127.0.0.1:{server.server_port}/sample.mp4'
    result=post('youtube',json={'url':'fixture'}).get_json()
    assert result.get('total')==5,result
    print('Passed')
