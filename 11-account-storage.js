// ==== Multi-Account Storage Management ====
const LS_ACCOUNTS = 'xenzio_accounts_list';
const LS_CURRENT_ACCOUNT = 'xenzio_current_account';
const TRIAL_DURATION = 60 * 60 * 1000; // 1 hour

class AccountManager {
  constructor() {
    this.currentAccount = null;
    this.accounts = this.loadAccounts();
    this.init();
  }

  init() {
    const saved = localStorage.getItem(LS_CURRENT_ACCOUNT);
    if (saved) {
      this.currentAccount = saved;
    }
  }

  loadAccounts() {
    try {
      return JSON.parse(localStorage.getItem(LS_ACCOUNTS) || '{}');
    } catch (e) {
      return {};
    }
  }

  saveAccounts() {
    localStorage.setItem(LS_ACCOUNTS, JSON.stringify(this.accounts));
  }

  createAccount(type, userData = {}) {
    const accountId = type === 'google' ? (userData.uid || uid()) : uid();
    const accountKey = type + '_' + accountId;

    this.accounts[accountKey] = {
      id: accountKey,
      type: type,
      userData: userData,
      createdAt: Date.now(),
      expiresAt: type === 'trial' ? Date.now() + TRIAL_DURATION : null,
      data: {} // Will store sessions, settings, etc scoped to this account
    };

    this.saveAccounts();
    this.switchToAccount(accountKey);
    return accountKey;
  }

  switchToAccount(accountKey) {
    if (!this.accounts[accountKey]) {
      console.error('Account not found:', accountKey);
      return false;
    }

    const account = this.accounts[accountKey];

    // Check if trial expired
    if (account.type === 'trial' && account.expiresAt && Date.now() > account.expiresAt) {
      this.deleteAccount(accountKey);
      toast('Waktu trial udah habis, data dihapus');
      return false;
    }

    this.currentAccount = accountKey;
    localStorage.setItem(LS_CURRENT_ACCOUNT, accountKey);

    // Migrate localStorage data to this account's scope
    this.loadAccountData();

    return true;
  }

  loadAccountData() {
    if (!this.currentAccount || !this.accounts[this.currentAccount]) return;

    const account = this.accounts[this.currentAccount];
    const storedData = account.data || {};

    // Restore session history
    if (storedData.sessions) {
      sessions = storedData.sessions;
    } else {
      sessions = {};
    }

    // Restore settings
    if (storedData.settings) {
      Object.assign(userSettings, storedData.settings);
    }

    // Restore other account-specific data
    if (storedData.activeId) activeId = storedData.activeId;
    if (storedData.userName) userName = storedData.userName;
    if (storedData.userPicture) userPicture = storedData.userPicture;

    renderHistList();
    renderMessages();
  }

  saveAccountData() {
    if (!this.currentAccount || !this.accounts[this.currentAccount]) return;

    const account = this.accounts[this.currentAccount];
    account.data = {
      sessions: sessions,
      activeId: activeId,
      userName: userName,
      userPicture: userPicture,
      settings: userSettings
    };

    this.saveAccounts();
  }

  deleteAccount(accountKey) {
    if (this.accounts[accountKey]) {
      delete this.accounts[accountKey];
      this.saveAccounts();

      if (this.currentAccount === accountKey) {
        const remaining = Object.keys(this.accounts);
        if (remaining.length > 0) {
          this.switchToAccount(remaining[0]);
        } else {
          this.currentAccount = null;
          localStorage.removeItem(LS_CURRENT_ACCOUNT);
        }
      }
    }
  }

  getAccountList() {
    return Object.entries(this.accounts).map(([key, acc]) => ({
      key: key,
      type: acc.type,
      name: acc.type === 'google' ? acc.userData.name : 'Trial User',
      email: acc.userData.email,
      avatar: acc.userData.picture,
      createdAt: acc.createdAt,
      expiresAt: acc.expiresAt,
      isExpired: acc.type === 'trial' && acc.expiresAt && Date.now() > acc.expiresAt
    }));
  }

  getCurrentAccountInfo() {
    if (!this.currentAccount || !this.accounts[this.currentAccount]) return null;
    const acc = this.accounts[this.currentAccount];
    return {
      key: this.currentAccount,
      type: acc.type,
      name: acc.type === 'google' ? acc.userData.name : 'Trial User',
      email: acc.userData.email,
      avatar: acc.userData.picture
    };
  }
}

// Initialize account manager
let accountManager = new AccountManager();

function handleGoogleLoginWithStorage(userData) {
  const googleAccountKey = 'google_' + userData.uid;

  if (!accountManager.accounts[googleAccountKey]) {
    accountManager.createAccount('google', userData);
  } else {
    accountManager.switchToAccount(googleAccountKey);
  }

  userName = userData.name;
  userPicture = userData.picture;

  accountManager.saveAccountData();
  renderHistList();
  renderMessages();
  updateTopbarTitle();
}

function startTrialWithStorage() {
  const trialKey = accountManager.createAccount('trial', {
    name: 'Trial User'
  });

  isTrialMode = true;
  localStorage.setItem(LS_IS_TRIAL, '1');
  userName = 'Trial User';

  accountManager.loadAccountData();
  renderHistList();
  renderMessages();
  updateTopbarTitle();
}

// Save account data sebelum meninggalkan page
window.addEventListener('beforeunload', () => {
  accountManager.saveAccountData();
});

// Check trial expiration periodically
setInterval(() => {
  if (accountManager.currentAccount && accountManager.accounts[accountManager.currentAccount]) {
    const acc = accountManager.accounts[accountManager.currentAccount];
    if (acc.type === 'trial' && acc.expiresAt && Date.now() > acc.expiresAt) {
      accountManager.deleteAccount(accountManager.currentAccount);
      toast('Waktu trial udah habis, auto logout...');
      setTimeout(() => window.location.reload(), 2000);
    }
  }
}, 10000); // Check every 10 seconds
