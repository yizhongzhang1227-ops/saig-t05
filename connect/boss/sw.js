self.addEventListener('push',event=>{
 const n=event.data?.json()||{}
 event.waitUntil(self.registration.showNotification(n.title||'点验 · 现场进展',{body:n.body||'打开老板助手查看最新消息。',tag:'dy-'+(n.seq||Date.now()),icon:'/boss/icon.png',badge:'/boss/icon.png',data:{point:n.point||''}}))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
  for(const w of windows)if(new URL(w.url).pathname.startsWith('/boss/')){await w.focus();w.postMessage({point:event.notification.data?.point||''});return}
  return self.clients.openWindow('/boss/')
 })())
})
