// Device-local data and account data use separate storage keys.
const StudySync = (() => {
  function connect({ read, replace, empty }) {
    const label = document.querySelector('#account-label');
    const status = document.querySelector('#sync-status');
    const action = document.querySelector('#sync-action');
    const signIn = document.querySelector('#sign-in');
    const signOut = document.querySelector('#sign-out');
    const backup = document.querySelector('#sync-backup');
    let account;
    let revision = null;
    let active = false;
    let busy = false;
    let pending = null;
    const pendingKey = () => 'study-planner-cloud-pending:' + account;

    function show(message, name, callback, canBackUp = false) {
      status.textContent = message;
      action.hidden = !callback;
      action.textContent = name ?? '';
      action.onclick = callback ?? null;
      backup.hidden = !canBackUp;
    }

    function savePending() {
      try {
        if (pending) localStorage.setItem(pendingKey(), JSON.stringify({ revision, state: pending }));
        else localStorage.removeItem(pendingKey());
      } catch {
        // Keep the unsent copy in memory if this browser cannot store it.
      }
    }

    function restorePending() {
      try {
        return JSON.parse(localStorage.getItem(pendingKey()));
      } catch {
        return null;
      }
    }

    async function request(options) {
      return fetch('/api/planner', { ...options, cache: 'no-store', signal: AbortSignal.timeout(8000) });
    }

    async function pull({ discard = false } = {}) {
      if (busy) return;
      const pendingAtStart = pending;
      busy = true;
      try {
        const result = await request();
        if (result.status === 401 && !account) {
          signIn.hidden = false;
          show('Sign in to sync across devices.');
          return;
        }
        if (!result.ok) throw new Error('Account unavailable');
        const remote = await result.json();
        if (typeof remote.account !== 'string' || !remote.account || (account && remote.account !== account)) {
          throw new Error('Account changed');
        }
        const firstCheck = !account;
        account = remote.account;
        label.textContent = 'Account';
        signIn.hidden = true;
        signOut.hidden = false;
        if (!firstCheck && pending && (!discard || pending !== pendingAtStart)) {
          busy = false;
          await push();
          return;
        }
        const unsent = firstCheck ? restorePending() : null;
        if (unsent?.state) {
          active = true;
          revision = unsent.revision;
          pending = unsent.state;
          replace(pending);
          if (revision !== remote.revision) {
            conflict();
            return;
          }
          busy = false;
          await push();
          return;
        }
        revision = remote.revision;
        if (discard) {
          pending = null;
          savePending();
        }
        if (remote.state || active) {
          active = true;
          replace(remote.state ?? empty());
          show('Synced to your ChatGPT account.', 'Sync now', () => pull());
        } else {
          show('Signed in. Set up sync from the device with your saved tasks.', 'Turn on sync', () => {
            active = true;
            changed();
          });
        }
      } catch {
        if (!account) signIn.hidden = false;
        show('Couldn’t connect to account sync.', 'Try again', pending && !discard ? push : () => pull({ discard }), Boolean(pending));
      } finally {
        busy = false;
      }
    }

    function conflict() {
      show('This planner changed on another device. Download this copy before loading the cloud version.',
        'Load cloud version', () => {
          if (window.confirm('Replace the unsynced copy on this device with the cloud version?')) void pull({ discard: true });
        }, true);
    }

    async function push() {
      if (busy) return;
      busy = true;
      show('Syncing…');
      try {
        while (pending) {
          const sent = pending;
          const result = await request({
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ account, revision, state: sent }),
          });
          if (result.status === 409) {
            conflict();
            return;
          }
          if (!result.ok) throw new Error('Sync failed');
          revision = (await result.json()).revision;
          if (pending === sent) pending = null;
          savePending();
        }
        show('Synced to your ChatGPT account.', 'Sync now', () => pull());
      } catch {
        show('Changes saved on this device. Cloud sync failed.', 'Retry sync', push, true);
      } finally {
        busy = false;
      }
    }

    function changed() {
      if (!active) return false;
      pending = structuredClone(read());
      savePending();
      void push();
      return true;
    }

    backup.addEventListener('click', () => {
      const file = new Blob([JSON.stringify(pending ?? read(), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'study-planner-backup.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    return { pull, changed, isActive: () => active };
  }

  return { connect };
})();
