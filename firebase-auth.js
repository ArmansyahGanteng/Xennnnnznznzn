// Firebase Authentication untuk XenzioChat. Tidak mengubah UI; hanya menghubungkan tombol Google yang sudah ada.
(function(){
  const cfg=window.XENZIO_FIREBASE_CONFIG||{};
  if(!cfg.apiKey || /^PASTE_|^your-/i.test(cfg.apiKey)){console.warn('Firebase belum dikonfigurasi. Isi firebase-config.js');return;}
  const load=s=>new Promise((ok,fail)=>{const x=document.createElement('script');x.src=s;x.onload=ok;x.onerror=fail;document.head.appendChild(x)});
  Promise.all([
    load('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js'),
    load('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js')
  ]).then(()=>{
    if(!firebase.apps.length) firebase.initializeApp(cfg);
    const auth=firebase.auth();
    const provider=new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({prompt:'select_account'});

    window.xenzioFirebaseLogin=async function(){
      try{
        // Popup is the normal web flow; redirect fallback helps mobile browsers that block popups.
        let result;
        try { result=await auth.signInWithPopup(provider); }
        catch(err){
          if(err?.code==='auth/popup-blocked' || err?.code==='auth/popup-closed-by-user'){
            await auth.signInWithRedirect(provider); return;
          }
          throw err;
        }
        const u=result.user;
        if(window.handleGoogleLoginFromFirebase) window.handleGoogleLoginFromFirebase(u);
      }catch(e){
        console.error('Firebase login:',e);
        if(typeof toast==='function')toast(e.message||'Login Firebase gagal');
      }
    };
    window.handleGoogleLoginFromFirebase=function(u){
      window.userName=u.displayName||'Pengguna';
      window.userPicture=u.photoURL||'';
      window.userEmail=u.email||u.uid;
      localStorage.setItem(window.LS_NAME||'xenziochat_username_v1',window.userName);
      localStorage.setItem(window.LS_PICTURE||'xenziochat_userpicture_v1',window.userPicture);
      localStorage.setItem(window.LS_EMAIL||'xenziochat_useremail_v1',window.userEmail);
      localStorage.removeItem('xenziochat_is_trial_v1');
      document.getElementById('welcome-overlay')?.classList.remove('show');
      if(typeof migrateLegacyAccountData==='function'&&typeof accountKey==='function')migrateLegacyAccountData(accountKey());
      if(typeof reloadAccountScopedState==='function')reloadAccountScopedState();
      if(typeof renderSidebarAccount==='function')renderSidebarAccount();
      if(typeof toast==='function')toast('Login berhasil sebagai '+window.userName);
    };
    auth.getRedirectResult().then(r=>{if(r?.user)window.handleGoogleLoginFromFirebase(r.user)}).catch(e=>console.warn('Firebase redirect:',e));
    auth.onAuthStateChanged(u=>{if(u){window.userName=u.displayName||window.userName||'Pengguna';window.userPicture=u.photoURL||window.userPicture||'';window.userEmail=u.email||window.userEmail||u.uid;}});
  }).catch(e=>console.warn('Firebase SDK gagal dimuat',e));
})();