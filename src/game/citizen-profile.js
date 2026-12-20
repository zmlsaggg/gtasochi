// Stable adult identities shared by all crowd LODs. No randomisation on slot reassignment.
const tops=[0x7394a6,0xa36c5b,0x71866a,0xb39a6f,0xd1c9b4,0x655d85,0x447b83,0x9c4749,0x867e70,0xb18c76,0x426281,0xa8a99a];
const bottoms=[0x424a55,0x4a3e39,0x3d4941,0x55545a,0x8b8678,0x374c67,0x746658,0x92979a];
const hairs=[0x2b211d,0x563925,0x98764b,0x332c29,0xb8aa89,0x777474];
const profileCache=new Map();
export function citizenProfile(index,female=false){
 const key=index*2+Number(female);if(profileCache.has(key))return profileCache.get(key);
 let n=(Math.imul(index+1,2654435761)>>>0);const random=()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};
 const age=20+Math.floor(random()*57),weight=.88+random()*.29,depth=.9+random()*.22;
 const profile=Object.freeze({id:index,female,age,weight,depth,shirt:tops[index%tops.length],pants:bottoms[(index*3+Math.floor(index/12))%bottoms.length],pattern:index%4,hair:age>58?0xa09e98:hairs[Math.floor(random()*hairs.length)],hairstyle:index%11===0?-1:(female?(index%2?1:2):index%3),headwear:index%7===0?'cap':index%7===3?'beanie':'none',glasses:index%5===0,name:(female?['Анна','Марина','Ольга','София','Елена','Ирина']:['Алексей','Максим','Андрей','Михаил','Денис','Виктор'])[index%6],voice:female?'feminine':'masculine'});if(profileCache.size>1024)profileCache.clear();profileCache.set(key,profile);return profile;
}
export function citizenReply(profile,topic,alarm=false){
 if(alarm)return 'Осторожнее! Что здесь происходит? Я лучше отойду.';
 const replies={hello:['Привет! Хорошего дня.','Здравствуйте. Как прогулка?','Привет. Сегодня приятно у моря.'],city:['Я обычно гуляю по ближайшим улицам. Дальше можно посмотреть маршрут на карте.','Здесь приятно пройтись пешком. Только осторожнее на переходах.','У моря хорошо, но на дорогах бывает шумно.'],day:['Всё спокойно. Вышли немного проветриться.','Спешу по делам, но пару слов сказать могу.','Сегодня решил не торопиться. Город лучше видно пешком.'],bye:['До встречи!','Удачной прогулки.','Всего доброго!']};
 const lines=replies[topic]??replies.hello;return lines[profile.id%lines.length];
}
export function chooseCitizen(peds,position,canSee=()=>true){
 let best=null,range=3.2;
 for(let i=0;i<peds.length;i++){const p=peds[i];if(p.dead||p.down>0||p.rag||p.flee>.2||p.crossing>0)continue;const d=Math.hypot(p.x-position.x,-p.y-position.z);if(d<range&&Math.abs((p.elevation??position.y)-position.y)<1.8&&canSee(p)){best={ped:p,index:i};range=d;}}
 return best;
}
