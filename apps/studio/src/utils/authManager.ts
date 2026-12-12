export interface UserProfile { username:string; displayName:string; avatar:string; role:'host'|'admin'; tiktokChannel:string; defaultDonationUrl:string; }
export interface AccountDonationSettings { url:string; title:string; qrImageUrl?:string; }
export const VALID_USERS:Record<string,{profile:UserProfile}> = {
shayeb:{profile:{username:'shayeb',displayName:'الشايب (Shayeb)',avatar:'/alshaib-streamer.jpg',role:'host',tiktokChannel:'soul80810',defaultDonationUrl:'https://tip.live/shayeb'}},
ashley:{profile:{username:'ashley',displayName:'آشلي (Ashley)',avatar:'/hunter-character.png',role:'host',tiktokChannel:'userashllay',defaultDonationUrl:'https://tip.live/ashley'}},
souls5209:{profile:{username:'souls5209',displayName:'souls5209',avatar:'/alshaib-logo.png',role:'host',tiktokChannel:'souls5209',defaultDonationUrl:'https://tip.live/souls5209'}},
admin:{profile:{username:'admin',displayName:'الإدارة (Admin)',avatar:'/alshaib-logo.png',role:'admin',tiktokChannel:'soul80810',defaultDonationUrl:'https://tip.live/admin'}}};
const DONATION_STORAGE_KEY='aep_donation_links', ACTIVE_DONATION_KEY='aep_active_donation_user';
let sessionUser:UserProfile|null=null;
export const authManager={
setSessionUser(user:UserProfile|null){sessionUser=user;if(typeof window!=='undefined')window.dispatchEvent(new Event('aep:auth-change'));},
getCurrentUser(){return sessionUser;},
async login(username:string,password:string):Promise<{success:boolean;error?:string;user?:UserProfile}>{try{const r=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password})});const d=await r.json();if(!r.ok||!d.success)return{success:false,error:d.error||'فشل تسجيل الدخول'};sessionUser=d.user;localStorage.setItem('aep_tiktok_channel',d.user.tiktokChannel);localStorage.setItem(ACTIVE_DONATION_KEY,d.user.username);window.dispatchEvent(new Event('aep:auth-change'));window.dispatchEvent(new Event('aep:tiktok-channel-change'));window.dispatchEvent(new Event('aep:donation-change'));return{success:true,user:d.user};}catch{return{success:false,error:'تعذر الاتصال بخدمة تسجيل الدخول'};}},
async logout(){try{await fetch('/api/auth/logout',{method:'POST'});}finally{sessionUser=null;window.dispatchEvent(new Event('aep:auth-change'));}},
getTikTokChannel(){return sessionUser?.tiktokChannel||(typeof window!=='undefined'?localStorage.getItem('aep_tiktok_channel')||'soul80810':'soul80810');},
getAllDonationSettings(){const defaults=Object.fromEntries(Object.entries(VALID_USERS).map(([k,v])=>[k,{url:v.profile.defaultDonationUrl,title:'رابط دعم '+v.profile.displayName+' 💎'}])) as Record<string,AccountDonationSettings>;if(typeof window==='undefined')return defaults;try{const saved=localStorage.getItem(DONATION_STORAGE_KEY);return saved?{...defaults,...JSON.parse(saved)}:defaults;}catch{return defaults;}},
getDonationForUser(username:string){return this.getAllDonationSettings()[username]||{url:VALID_USERS[username]?.profile.defaultDonationUrl||'https://tip.live',title:'رابط دعم '+username+' 💎'};},
saveDonationForUser(username:string,settings:AccountDonationSettings){if(typeof window==='undefined')return;const all=this.getAllDonationSettings();all[username]=settings;localStorage.setItem(DONATION_STORAGE_KEY,JSON.stringify(all));window.dispatchEvent(new Event('aep:donation-change'));},
getActiveDonationUser(){if(typeof window==='undefined')return'shayeb';const v=localStorage.getItem(ACTIVE_DONATION_KEY);return v&&VALID_USERS[v]?v:sessionUser?.username||'shayeb';},
setActiveDonationUser(username:string){if(typeof window==='undefined'||!VALID_USERS[username])return;localStorage.setItem(ACTIVE_DONATION_KEY,username);window.dispatchEvent(new Event('aep:donation-change'));},
getActiveDonation(){const key=this.getActiveDonationUser(),user=VALID_USERS[key]?.profile||VALID_USERS.shayeb.profile;return{user,settings:this.getDonationForUser(key)};}
};