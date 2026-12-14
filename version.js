/* Version format: v[DD][MM].[YYYY]  (day, month, year of the release). Example: 12 Dec 2026 = v1212.2026
   Bump this and add a CHANGELOG.md entry on every update.
   APP_BUILD is a checksum of the app files, worked out in the browser when the app loads
   (first 8 characters of a SHA-256 of index.html, app.js, rates.js and styles.css). Any change to those files changes it. */
window.APP_VERSION = "v1212.2026";
window.APP_BUILD = "…";
(function(){
  if(!(window.crypto && crypto.subtle && location.protocol.startsWith('http'))){ window.APP_BUILD = 'local'; return; }
  Promise.all(['index.html','app.js','rates.js','styles.css'].map(f=>fetch(f,{cache:'no-store'}).then(r=>r.ok?r.text():'')))
    .then(parts=>crypto.subtle.digest('SHA-256', new TextEncoder().encode(parts.join('\n'))))
    .then(buf=>{ window.APP_BUILD=[...new Uint8Array(buf)].slice(0,4).map(b=>b.toString(16).padStart(2,'0')).join('');
      const el=document.getElementById('ver'); if(el) el.textContent=`${window.APP_VERSION} · build ${window.APP_BUILD}`; })
    .catch(()=>{ window.APP_BUILD='local'; });
})();
