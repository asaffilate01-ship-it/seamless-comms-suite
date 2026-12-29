class Bridge extends AudioWorkletProcessor{
 constructor(){super();this.buf=new Int16Array(4000);this.at=0}
 process(inputs){
  const mono=inputs[0]?.[0]
  if(mono)for(const s of mono){
   this.buf[this.at++]=Math.round(Math.min(1,Math.max(-1,s))*32767)
   if(this.at===4000){this.port.postMessage(this.buf,[this.buf.buffer]);this.at=0;this.buf=new Int16Array(4000)}
  }
  return true
 }
}
registerProcessor('class-mic',Bridge)
