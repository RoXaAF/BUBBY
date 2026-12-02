export function trailHeight(x){
 return 266 + 23*Math.sin(Math.PI*x) - 11*x;
}

export function meadow(c,{trail=false}={}){
 const g=c.getContext('2d');
 function draw(){const w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;c.width=w*1.5;c.height=h*1.5;g.setTransform(c.width/1000,0,0,c.height/340,0,0);
 const poly=(color,pts)=>{g.fillStyle=color;g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill()};
 const oval=(color,x,y,rx,ry)=>{g.fillStyle=color;g.beginPath();g.ellipse(x,y,rx,ry,0,0,7);g.fill()};
 g.fillStyle='#ccecdf';g.fillRect(0,0,1000,340);
 const sunRadius=trail?Math.min(w,h)*.033:0;
 oval('#fff2ba',843,64,trail?sunRadius*1000/w:34,trail?sunRadius*340/h:34);
 for(const [x,y,s] of [[530,49,1],[920,107,.7],[340,80,.56],[682,82,.48]]){oval('#f5f9e9',x,y,35*s,7*s);oval('#f5f9e9',x-8*s,y-5*s,14*s,10*s);oval('#f5f9e9',x+8*s,y-4*s,12*s,9*s)}
 poly('#a9d8bd',[[0,218],[140,168],[230,191],[451,110],[561,158],[696,92],[820,146],[932,99],[1000,131],[1000,340],[0,340]]);
 poly('#bce2c6',[[451,110],[382,164],[561,158]]);poly('#93c9b0',[[696,92],[668,150],[820,146]]);
 poly('#94c89e',[[0,222],[173,195],[355,225],[492,171],[632,195],[795,151],[1000,193],[1000,340],[0,340]]);
 const tree=(x,y,s)=>{poly('#786e4c',[[x-2*s,y],[x+2*s,y],[x+2*s,y-23*s],[x-2*s,y-23*s]]);for(let i=0;i<3;i++){let a=y-(9+10*i)*s,b=(15-3*i)*s;poly('#55997a',[[x,a-27*s],[x-b,a],[x+b,a]]);poly('#70ab85',[[x,a-27*s],[x-b,a],[x,a]])}};
 [[545,181,.83],[570,181,.55],[603,185,.76],[879,162,.84],[907,166,1.12],[950,180,1.4],[990,187,1.8],[457,185,.55]].forEach(a=>tree(...a));
 poly('#c5df9e',[[0,223],[210,206],[470,223],[675,192],[835,201],[1000,184],[1000,340],[0,340]]);
 poly('#b3d891',[[0,280],[197,240],[485,256],[755,224],[1000,239],[1000,340],[0,340]]);
 poly('#a4ce85',[[0,320],[184,294],[373,308],[628,272],[830,285],[1000,253],[1000,340],[0,340]]);
 if(trail){
  const edge=Array.from({length:51},(_,i)=>[i*20,trailHeight(i/50)]);
  const back=edge.slice().reverse();
  poly('#8fb975',[...edge.map(([x,y])=>[x,y-14]),...back.map(([x,y])=>[x,y+19])]);
  poly('#f2ddb0',[...edge.map(([x,y])=>[x,y-13]),...back.map(([x,y])=>[x,y+15])]);
  for(let i=0;i<38;i++){const x=(i*117)%1000;oval('#debe8a',x,trailHeight(x/1000)+(i*7)%21-10,1.2+(i%3),.6)}
 }else oval('#8db879',716,293,102,10);
 for(let i=0;i<75;i++){let x=(i*137)%1000,y=240+(i*37)%100;if(trail&&Math.abs(y-trailHeight(x/1000))<24)continue;poly('#83b777',[[x,y],[x-4,y-6],[x+1,y-2],[x+4,y-8],[x+3,y]]);if(i%7===0){for(let j=0;j<5;j++)oval('#fff8ce',x+3*Math.cos(j*1.26),y-6+3*Math.sin(j*1.26),2.5,2.5);oval('#dfa34d',x,y-6,2,2)}}
 }
 const observer=new ResizeObserver(draw);observer.observe(c);draw();
 return ()=>observer.disconnect();
}
