// “Frames”, change 15. The real notch reads the same fixture task used to
// photograph the workspace. A count press goes through the app's host.show.
(() => {
  const scenes = /*STORY_RECORDS*/{};
  const records = {...scenes.rest};
  /*FAKE_RUNTIME*/
  const fake = window.__fake;
  let revision = 1000;
  localStorage.setItem('tasktap.lastProject', records.projects[0].id);
  window.showChapter = step => {
    const next = scenes[step];
    if (!next) return;
    // The voice badge uses a fixture level and destination without opening a microphone.
    window.__speech.talk.asking = step === 'say';
    const sets = ['thoughts','questions','results','sessions','terminals','dictations'].map(c => ({
      c, del:fake.records[c].filter(old => !next[c].some(row => row.id === old.id)).map(row => row.id),
      put:next[c].map(row => ({...row,rev:revision+1})),
    }));
    fake.push({t:'change', rev:++revision, sets});
    fake.shown = null;
  };
  const bridge = window.__TAURI_INTERNALS__;
  const invoke = bridge.invoke.bind(bridge);
  bridge.invoke = async (command, args) => {
    const reply = await invoke(command, args);
    if (command === 'bridge_host' && JSON.parse(args.frame).name === 'host.show') {
      const shown = fake.shown;
      if (shown?.surface === 'workspace') parent.postMessage({tasktap:'workspace', at:shown.at}, location.origin);
    }
    return reply;
  };
  const ready = setInterval(() => {
    if (!window.__speech || !window.__records.projects.size) return;
    clearInterval(ready);
    fake.emit({do:'geometry',width:120,height:32,cutout:false,wing:0,offset:0});
    parent.postMessage({tasktap:'count-ready'}, location.origin);
  }, 25);
})();
