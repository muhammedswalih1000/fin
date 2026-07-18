/**
 * Vortex Finance — PIN Lock Controller
 * Handles first-time PIN setup, PIN entry verification, and PIN management.
 * Uses a simple SHA-256-like approach via the Web Crypto API for secure storage.
 */

window.PinLock = (function () {

  // --- State ---
  let mode = 'enter';       // 'enter' | 'setup' | 'confirm'
  let setupPin = '';        // temporarily holds first entry during setup confirm step
  let enteredPin = '';
  let shakeTimeout = null;
  let failedAttempts = 0;
  const MAX_ATTEMPTS = 5;
  const LOCKOUT_KEY = 'antigravity_pin_lockout_until';

  // --- Hashing (Web Crypto SHA-256) ---
  async function hashPin(pin) {
    const msgBuffer = new TextEncoder().encode(pin + 'vortex-finance-salt-2026');
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  // --- DOM Helpers ---
  function getDots() {
    return document.getElementById('pinDots');
  }

  function getTitle() {
    return document.getElementById('pinTitle');
  }

  function getSubtitle() {
    return document.getElementById('pinSubtitle');
  }

  function getErrorMsg() {
    return document.getElementById('pinError');
  }

  function getForgotBtn() {
    return document.getElementById('pinForgotBtn');
  }

  function updateDots() {
    const dots = getDots();
    if (!dots) return;
    const len = enteredPin.length;
    dots.innerHTML = '';
    for (let i = 0; i < 4; i++) {
      const dot = document.createElement('div');
      dot.className = 'pin-dot' + (i < len ? ' filled' : '');
      dots.appendChild(dot);
    }
  }

  function shakeDisplay() {
    const display = document.getElementById('pinDisplay');
    if (!display) return;
    display.classList.add('shake');
    clearTimeout(shakeTimeout);
    shakeTimeout = setTimeout(() => display.classList.remove('shake'), 600);
  }

  function setError(msg) {
    const el = getErrorMsg();
    if (el) {
      el.textContent = msg;
      el.style.opacity = '1';
    }
  }

  function clearError() {
    const el = getErrorMsg();
    if (el) {
      el.textContent = '';
      el.style.opacity = '0';
    }
  }

  function showOverlay() {
    const overlay = document.getElementById('pinOverlay');
    if (overlay) {
      overlay.style.display = 'flex';
      requestAnimationFrame(() => overlay.classList.add('visible'));
    }
  }

  function hideOverlay() {
    const overlay = document.getElementById('pinOverlay');
    if (!overlay) return;
    overlay.classList.add('unlocking');
    setTimeout(() => {
      overlay.style.display = 'none';
      overlay.classList.remove('visible', 'unlocking');
    }, 600);
  }

  // --- Lockout logic ---
  function isLockedOut() {
    const lockUntil = localStorage.getItem(LOCKOUT_KEY);
    if (!lockUntil) return false;
    if (Date.now() < Number(lockUntil)) return true;
    localStorage.removeItem(LOCKOUT_KEY);
    failedAttempts = 0;
    return false;
  }

  function getLockoutRemainingSeconds() {
    const lockUntil = localStorage.getItem(LOCKOUT_KEY);
    if (!lockUntil) return 0;
    return Math.max(0, Math.ceil((Number(lockUntil) - Date.now()) / 1000));
  }

  function triggerLockout() {
    const lockDuration = 60 * 1000; // 60 seconds
    localStorage.setItem(LOCKOUT_KEY, String(Date.now() + lockDuration));
    setError('Too many attempts. Locked for 60 seconds.');
    shakeDisplay();
    startLockoutCountdown();
  }

  function startLockoutCountdown() {
    const interval = setInterval(() => {
      const remaining = getLockoutRemainingSeconds();
      if (remaining <= 0) {
        clearInterval(interval);
        failedAttempts = 0;
        clearError();
        updateModeUI();
        return;
      }
      setError(`Too many attempts. Try again in ${remaining}s.`);
    }, 1000);
  }

  // --- Mode Switching ---
  function setMode(newMode) {
    mode = newMode;
    enteredPin = '';
    updateDots();
    clearError();
    updateModeUI();
  }

  function updateModeUI() {
    const title = getTitle();
    const subtitle = getSubtitle();
    const forgotBtn = getForgotBtn();

    if (mode === 'enter') {
      if (title) title.textContent = 'Welcome Back';
      if (subtitle) subtitle.textContent = 'Enter your 4-digit PIN to unlock';
      if (forgotBtn) forgotBtn.style.display = 'inline-block';
    } else if (mode === 'setup') {
      if (title) title.textContent = 'Secure Your App';
      if (subtitle) subtitle.textContent = 'Create a 4-digit PIN to protect your finances';
      if (forgotBtn) forgotBtn.style.display = 'none';
    } else if (mode === 'confirm') {
      if (title) title.textContent = 'Confirm PIN';
      if (subtitle) subtitle.textContent = 'Re-enter the same 4-digit PIN';
      if (forgotBtn) forgotBtn.style.display = 'none';
    }
  }

  // --- Input Handling ---
  function pressDigit(digit) {
    if (isLockedOut()) return;
    if (enteredPin.length >= 4) return;
    enteredPin += String(digit);
    updateDots();

    if (enteredPin.length === 4) {
      // Small delay so last dot visually fills before processing
      setTimeout(() => processPin(), 150);
    }
  }

  function pressDelete() {
    if (enteredPin.length > 0) {
      enteredPin = enteredPin.slice(0, -1);
      updateDots();
    }
  }

  async function processPin() {
    if (mode === 'setup') {
      // Save the first entry and move to confirm step
      setupPin = enteredPin;
      setMode('confirm');
      return;
    }

    if (mode === 'confirm') {
      if (enteredPin === setupPin) {
        // Save the hashed PIN
        const hashed = await hashPin(enteredPin);
        window.FinanceStore.setPin(hashed);
        setupPin = '';
        hideOverlay();
      } else {
        setError("PINs don't match. Try again.");
        shakeDisplay();
        enteredPin = '';
        setTimeout(() => setMode('confirm'), 300);
      }
      return;
    }

    if (mode === 'enter') {
      if (isLockedOut()) {
        shakeDisplay();
        return;
      }

      const hashed = await hashPin(enteredPin);
      const stored = window.FinanceStore.getPin();

      if (hashed === stored) {
        failedAttempts = 0;
        hideOverlay();
      } else {
        failedAttempts++;
        const remaining = MAX_ATTEMPTS - failedAttempts;

        if (failedAttempts >= MAX_ATTEMPTS) {
          triggerLockout();
        } else {
          setError(`Incorrect PIN. ${remaining} attempt${remaining !== 1 ? 's' : ''} left.`);
          shakeDisplay();
        }

        enteredPin = '';
        updateDots();
      }
    }
  }

  // --- Forgot PIN ---
  function handleForgotPin() {
    const confirmMsg = 'To reset your PIN, all financial data will be cleared.\n\nAre you sure you want to continue?';
    if (confirm(confirmMsg)) {
      window.FinanceStore.removePin();
      window.FinanceStore.clearAll();
      failedAttempts = 0;
      localStorage.removeItem(LOCKOUT_KEY);
      setMode('setup');
    }
  }

  // --- Keyboard Support ---
  function handleKeyboard(e) {
    const overlay = document.getElementById('pinOverlay');
    if (!overlay || overlay.style.display === 'none') return;

    if (e.key >= '0' && e.key <= '9') {
      pressDigit(Number(e.key));
    } else if (e.key === 'Backspace') {
      pressDelete();
    }
  }

  // --- Public Init ---
  function init() {
    // Bind keyboard listener
    document.addEventListener('keydown', handleKeyboard);

    // Bind numpad buttons
    document.querySelectorAll('.pin-key[data-digit]').forEach(btn => {
      btn.addEventListener('click', () => pressDigit(Number(btn.getAttribute('data-digit'))));
    });

    const deleteBtn = document.getElementById('pinDeleteBtn');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', pressDelete);
    }

    const forgotBtn = document.getElementById('pinForgotBtn');
    if (forgotBtn) {
      forgotBtn.addEventListener('click', handleForgotPin);
    }

    // Check lockout on init
    if (isLockedOut()) {
      setError(`Too many attempts. Try again in ${getLockoutRemainingSeconds()}s.`);
      startLockoutCountdown();
    }

    showOverlay();

    // Determine initial mode
    if (window.FinanceStore.hasPin()) {
      setMode('enter');
    } else {
      setMode('setup');
    }

    updateDots();
  }

  return { init, pressDigit, pressDelete, handleForgotPin };
})();
