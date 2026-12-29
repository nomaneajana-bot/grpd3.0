// Every drawing in the app is made here, as SVG text. No image files.

import type { Cover } from "@/shared/types";

const L = (p: string, w: number, c: string) =>`<polyline points="${p}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
function pose(k: number, [skin, vest, short, hair, shoe]: string[]) {
 const a=k?{bl:'46,72 60,92 48,116',bs:'46,118 57,119',fl:'46,72 40,95 20,92',fs:'17,91 13,99',ba:'52,40 62,56 74,48',fa:'52,40 36,52 46,64'}
          :{bl:'46,72 38,96 14,100',bs:'11,98 8,108',fl:'46,72 70,82 66,108',fs:'65,111 77,109',ba:'52,40 35,51 45,64',fa:'52,40 64,55 78,45'};
 const th = (s: string) =>{const q=s.split(' ').map(v=>v.split(',').map(Number));return `${q[0]} ${q[0].map((v,i)=>v+(q[1][i]-v)*.55)}`};
 return L(a.ba,7,skin)+L(a.bl,9,skin)+L(th(a.bl),14,short)+L(a.bs,8,shoe)+L('56,27 54,36',8,skin)+L('53,42 47,66',20,vest)+L(a.fl,9.500,skin)+L(th(a.fl),15,short)+L(a.fs,8.500,shoe)
 +`<rect x="43" y="44" width="15" height="13" rx="1.500" fill="#fff" transform="rotate(13 50 50)"/><path d="M47 51l7 1.600" stroke="#062b3a" stroke-width="3"/>`
 +L(a.fa,7.500,skin)+`<circle cx="59" cy="17" r="10.500" fill="${skin}"/>`+hair;
}
const H = [(c: string) =>`<path d="M48 18c-2-13 18-17 22-4-7 0-13 0-15 7z" fill="${c}"/><circle cx="46" cy="13" r="6" fill="${c}"/>`,(c: string) => `<path d="M49 20c-4-14 17-18 21-6-8-1-13 1-15 8z" fill="${c}"/>`,(c: string) => `<path d="M48 15c2-12 20-12 22 0l7 1-1 3H49z" fill="${c}"/>`];
const R = (x: number, y: number, s: number, c: string[], ph: number) =>`<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="46" cy="122" rx="34" ry="4.500" fill="#021821" opacity=".45"/><g class="r1">${pose(ph,c)}</g><g class="r2" opacity="0">${pose(1-ph,c)}</g></g>`;
const RUN=[['#7a4526','#19c8c0','#062b3a',H[0]('#1c0f14'),'#ffdd33'],['#c98757','#ffdd33','#ff2e63',H[1]('#24140f'),'#fff'],['#e3ab80','#fff','#0d6f86',H[2]('#ff2e63'),'#ff7a1a'],['#94582f','#ff7a1a','#062b3a',H[1]('#150b0c'),'#19c8c0']];
const palm = (x: number, y: number, s: number, c: string) =>`<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="${c}" stroke-linecap="round"><path d="M0 0C3-30-2-55 5-82" stroke-width="6"/><path d="M5-82c-12-14-28-12-36 0M5-82C0-98-14-103-26-98M5-82c12-14 28-12 36 0M5-82c5-16 19-21 31-16M5-82c-7-2-20 6-23 17M5-82c9 0 21 7 23 18" stroke-width="7"/></g>`;
const mosque = (x: number, y: number, s: number, a: string, b: string) =>`<g transform="translate(${x} ${y}) scale(${s})"><path d="M20-52H150V0H20z" fill="${a}"/><path d="M30-52l16-15h78l16 15z" fill="${b}"/><path d="M36 0v-24a8 8 0 0116 0V0zM62 0v-24a8 8 0 0116 0V0zM88 0v-24a8 8 0 0116 0V0zM114 0v-24a8 8 0 0116 0V0z" fill="${b}"/><path d="M-12-164H22V0H-12z" fill="${a}"/><path d="M8-164H22V0H8z" fill="${b}"/><path d="M-12-164v-8h5v5h5v-5h5v5h5v-5h5v5h4v-5h5v8z" fill="${a}"/><path d="M-3-198H13v32H-3z" fill="${a}"/><path d="M-3-198l8-13 8 13z" fill="${b}"/><path d="M5-211v-13" stroke="${a}" stroke-width="2.500"/><path d="M-5-140a5 5 0 0110 0v18H-5zM-5-98a5 5 0 0110 0v18H-5z" fill="${b}"/></g>`;
const pine = (x: number, y: number, s: number, c: string) =>`<g transform="translate(${x} ${y}) scale(${s})"><path d="M-4 0v-24h8V0z" fill="#5b3216"/><path d="M0-112l22 38h-10l18 32H16l18 26h-68l18-26h-14l18-32h-10z" fill="${c}"/></g>`;
const lamp = (x: number, foot: number, up: number, y = foot - up + 104) =>`<path d="M${x} ${foot}v-${up}" stroke="#e9f6ff" stroke-width="5"/><rect x="${x-22}" y="${y-122}" width="44" height="22" rx="4" fill="#fff"/><path d="M${x-13} ${y-111}h.1M${x} ${y-111}h.1M${x+13} ${y-111}h.1" stroke="#ffdd33" stroke-width="9" stroke-linecap="round"/>`;
let uid=0;
/**
 * One picture, 400 wide and `h` high: a place, a road, and `n` runners.
 * `lift` raises the road, to leave room for a card over the bottom.
 */
export function scene(kind: Cover, h: number, n = 4, anim = false, lift = 0) {
 const id='s'+(++uid),y=h-62-lift,sky={corniche:['#ff2e63','#ff9d6b'],parc:['#12b5bd','#a9f0dc'],marina:['#073b57','#1391a0'],piste:['#1a6fe0','#9fdcff'],foret:['#ffc94a','#fff0b8'],collines:['#5a3fb0','#ffb27a']}[kind];
 let bg='';
 if(kind==='corniche')bg=`<circle cx="285" cy="${y-42}" r="66" fill="#ffdd33"/><path d="M0 ${y-42}h400v60H0z" fill="#0fa3b1"/><path d="M225 ${y-34}h120M205 ${y-22}h160M238 ${y-10}h100" stroke="#ffdd33" stroke-width="5" stroke-linecap="round"/><path d="M0 ${y-24}h90M20 ${y-12}h70" stroke="#6fe3df" stroke-width="3" stroke-linecap="round"/>${mosque(48,y-38,h>300?.74:.52,'#c41c50','#96103b')}<path d="M0 ${y-39}h178l-14 9H0z" fill="#7d0c31"/>${palm(376,y+4,h>300?1.1:.8,'#7d0c31')}`;
 if(kind==='parc')bg=`<circle cx="70" cy="${h*.3}" r="30" fill="#fff" opacity=".9"/><path d="M0 ${y-30}c60-40 120-30 170-8s140-46 230-12v60H0z" fill="#0c8f8f"/><path d="M0 ${y-6}c90-30 210-20 400-8v30H0z" fill="#0a6d74"/>${palm(50,y+4,.9,'#064b56')}${palm(338,y+4,1.05,'#064b56')}${palm(296,y+3,.7,'#07606a')}`;
 if(kind==='marina')bg=`<circle cx="318" cy="${h*.27}" r="25" fill="#ffdd33"/><circle cx="308" cy="${h*.25}" r="21" fill="#0a4a63"/><path d="M0 ${y-56}h44v-34h36v22h30v-46h34v60h40v-24h46v44h170v44H0z" fill="#052c40"/><g fill="#ffdd33"><path d="M54 ${y-80}h7v7h-7zM66 ${y-64}h7v7h-7zM118 ${y-96}h7v7h-7zM128 ${y-80}h7v7h-7zM118 ${y-62}h7v7h-7zM194 ${y-60}h7v7h-7zM208 ${y-46}h7v7h-7z"/></g><path d="M0 ${y-18}h400v26H0z" fill="#0d6f86"/><path d="M252 ${y-22}l0-62 30 56zM246 ${y-22}l0-44-22 38z" fill="#fff"/><path d="M216 ${y-18}h76l-10 13h-56z" fill="#ff2e63"/>`;
 if(kind==='piste'){const seats=[0,1,2].map(r=>`<path d="M${70+r*8} ${y-58+r*17}h${260-r*16}" stroke="${['#ffdd33','#ff2e63','#ffdd33'][r]}" stroke-width="9" stroke-dasharray="9 7"/>`).join('');bg=`${lamp(26,y-6,h>200?104:66)}${lamp(374,y-6,h>200?104:66)}<path d="M52 ${y-84}h296l-10 12H62z" fill="#fff"/><path d="M58 ${y-72}h284v60H58z" fill="#0b3f8f"/>${seats}<path d="M0 ${y-16}h400v24H0z" fill="#1fa35c"/>`;}
 if(kind==='foret')bg=`<circle cx="210" cy="${y-62}" r="38" fill="#fff" opacity=".85"/><path d="M0 ${y-46}c70-24 130-10 200-14s140-20 200 2v70H0z" fill="#8fce6a"/>${[20,74,128,262,318,372].map((x,i)=>pine(x,y-10,i%2?.62:.78,'#3f9a5b')).join('')}<path d="M0 ${y-16}c120-12 260-10 400 0v26H0z" fill="#2c7a48"/>${pine(6,y+6,1.15,'#14573a')}${pine(104,y+6,.9,'#186544')}${pine(300,y+6,.95,'#186544')}${pine(392,y+6,1.2,'#14573a')}`;
 if(kind==='collines')bg=`<circle cx="96" cy="${y-78}" r="27" fill="#ffdd33"/><g transform="translate(0 ${y-20}) scale(1 ${h>200?1:.72})"><path d="M120 0l78-92 40 44 34-30 92 78z" fill="#6d5bc4"/><path d="M198 -92l-22 26 14-4 9 9 10-8 12 6zM272 -78l-14 13 12-2 8 7 12-3z" fill="#fff"/></g><path d="M0 ${y-44}c70-38 150-20 210 4s130 6 190-22v72H0z" fill="#f08a3c"/><path d="M0 ${y-14}c80-30 180-26 260-10s110 0 140-8v44H0z" fill="#c4562a"/>`;
 // A running track has lanes, a forest or hill has an earth path, the rest a road.
 const ground=kind==='piste'?'#c23b2c':kind==='foret'?'#0f3d2c':kind==='collines'?'#5a2114':'#062b3a',edge=kind==='piste'?'#fff':kind==='foret'?'#4fae68':kind==='collines'?'#ffb27a':'#fff';
 const lines=kind==='piste'?[18,38].map(d=>`<path d="M0 ${y+d}h400" stroke="#fff" stroke-opacity=".8" stroke-width="2.5"/>`).join(''):kind==='foret'||kind==='collines'?'':`<path d="M0 ${h-8-lift}h400" stroke="#fff" stroke-opacity=".5" stroke-width="3" stroke-dasharray="34 24"/>`;
 const s=h>300?1.02:.76,ry=h-24-124*s-lift,xs=n===1?[150]:h>300?[-2,82,172,270]:[34,110,190,274];
 return `<svg viewBox="0 0 400 ${h}" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs><rect width="400" height="${h}" fill="url(#${id})"/>${bg}<path d="M0 ${y}h400v170H0z" fill="${ground}"/><path d="M0 ${y}h400" stroke="${edge}" stroke-width="5"/>${lines}<g class="${anim?'pack':'still'}">${xs.slice(0,n).map((x,i)=>R(x,ry+(i%2)*7,s,RUN[i],i%2)).join('')}</g></svg>`;
}
