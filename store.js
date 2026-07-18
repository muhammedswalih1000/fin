/**
 * FinanceStore - Client-side state manager and persistence layer
 * Persists data to localStorage and provides default dummy data.
 */

window.FinanceStore = (function() {
  const STORAGE_KEY = 'antigravity_finance_tracker_data';

  // Default initial data structure
  const defaultData = {
    settings: {
      currency: '$',
      userName: 'Alex Morgan',
      theme: 'dark'
    },
    budgets: {
      'Groceries': 450,
      'Dining Out': 300,
      'Entertainment': 200,
      'Utilities': 250,
      'Shopping': 400,
      'Transport': 150
    },
    incomes: [
      { id: 'inc-1', source: 'Monthly Salary', amount: 5200, frequency: 'monthly', date: '2026-07-01', category: 'Salary' },
      { id: 'inc-2', source: 'UI Design Freelance', amount: 1200, frequency: 'one-time', date: '2026-07-15', category: 'Freelance' },
      { id: 'inc-3', source: 'Dividend Payout', amount: 150, frequency: 'monthly', date: '2026-07-10', category: 'Investment' }
    ],
    expenses: [
      { id: 'exp-1', category: 'Rent', amount: 1600, date: '2026-07-01', description: 'Apartment monthly rent' },
      { id: 'exp-2', category: 'Groceries', amount: 320, date: '2026-07-03', description: 'Weekly groceries restocking' },
      { id: 'exp-3', category: 'Dining Out', amount: 124.50, date: '2026-07-05', description: 'Dinner with friends' },
      { id: 'exp-4', category: 'Utilities', amount: 185.20, date: '2026-07-08', description: 'Electricity & High-speed Internet' },
      { id: 'exp-5', category: 'Entertainment', amount: 89.90, date: '2026-07-12', description: 'Concert tickets' },
      { id: 'exp-6', category: 'Shopping', amount: 210.00, date: '2026-07-14', description: 'New running shoes' },
      { id: 'exp-7', category: 'Transport', amount: 65.00, date: '2026-07-11', description: 'Fuel & transit pass' }
    ],
    savings: [
      { id: 'sav-1', name: 'Emergency Fund', target: 12000, saved: 6500, deadline: '2026-12-31', color: 'indigo' },
      { id: 'sav-2', name: 'Japan Travel 2027', target: 6000, saved: 2400, deadline: '2027-04-30', color: 'rose' },
      { id: 'sav-3', name: 'New Workstation', target: 2500, saved: 1800, deadline: '2026-09-15', color: 'emerald' }
    ],
    debts: [
      { id: 'deb-1', name: 'Student Loan', principal: 18500, currentBalance: 14200, interestRate: 4.8, minPayment: 250, type: 'i_owe' },
      { id: 'deb-2', name: 'Premium Credit Card', principal: 5000, currentBalance: 2800, interestRate: 19.5, minPayment: 120, type: 'i_owe' },
      { id: 'deb-3', name: 'Loan to Sam (Friend)', principal: 800, currentBalance: 500, interestRate: 0, minPayment: 50, type: 'owed_to_me' }
    ]
  };

  let state = {};

  // Deep clone utility
  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  // Load from local storage or set defaults
  function load() {
    try {
      const dataString = localStorage.getItem(STORAGE_KEY);
      if (dataString) {
        state = JSON.parse(dataString);
        // Migrations / validation check
        if (!state.settings || !state.incomes || !state.expenses || !state.savings || !state.debts) {
          throw new Error("Invalid schema");
        }
      } else {
        state = clone(defaultData);
        save();
      }
    } catch (e) {
      console.warn("Storage reading failed or was corrupt, resetting to defaults", e);
      state = clone(defaultData);
      save();
    }
  }

  // Save current state
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.error("Failed to save state to localStorage", e);
    }
  }

  // Initialize immediately
  load();

  return {
    // State Accessors
    getState: () => state,
    getSettings: () => state.settings,
    getBudgets: () => state.budgets,
    getIncomes: () => state.incomes,
    getExpenses: () => state.expenses,
    getSavings: () => state.savings,
    getDebts: () => state.debts,

    // Settings
    updateSettings: function(newSettings) {
      state.settings = { ...state.settings, ...newSettings };
      save();
    },

    // Budgets
    updateBudget: function(category, limit) {
      if (limit === null || limit === undefined || limit < 0) {
        delete state.budgets[category];
      } else {
        state.budgets[category] = Number(limit);
      }
      save();
    },

    // Incomes CRUD
    addIncome: function(income) {
      const newIncome = {
        id: 'inc-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
        source: income.source || 'Income Source',
        amount: Number(income.amount) || 0,
        frequency: income.frequency || 'monthly',
        date: income.date || new Date().toISOString().split('T')[0],
        category: income.category || 'General'
      };
      state.incomes.push(newIncome);
      save();
      return newIncome;
    },
    updateIncome: function(id, updatedIncome) {
      const idx = state.incomes.findIndex(i => i.id === id);
      if (idx !== -1) {
        state.incomes[idx] = { ...state.incomes[idx], ...updatedIncome, id };
        save();
      }
    },
    deleteIncome: function(id) {
      state.incomes = state.incomes.filter(i => i.id !== id);
      save();
    },

    // Expenses CRUD
    addExpense: function(expense) {
      const newExpense = {
        id: 'exp-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
        category: expense.category || 'General',
        amount: Number(expense.amount) || 0,
        date: expense.date || new Date().toISOString().split('T')[0],
        description: expense.description || ''
      };
      state.expenses.push(newExpense);
      save();
      return newExpense;
    },
    updateExpense: function(id, updatedExpense) {
      const idx = state.expenses.findIndex(e => e.id === id);
      if (idx !== -1) {
        state.expenses[idx] = { ...state.expenses[idx], ...updatedExpense, id };
        save();
      }
    },
    deleteExpense: function(id) {
      state.expenses = state.expenses.filter(e => e.id !== id);
      save();
    },

    // Savings Goals CRUD
    addSavingsGoal: function(goal) {
      const newGoal = {
        id: 'sav-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
        name: goal.name || 'Savings Goal',
        target: Number(goal.target) || 100,
        saved: Number(goal.saved) || 0,
        deadline: goal.deadline || '',
        color: goal.color || 'indigo'
      };
      state.savings.push(newGoal);
      save();
      return newGoal;
    },
    updateSavingsGoal: function(id, updatedGoal) {
      const idx = state.savings.findIndex(s => s.id === id);
      if (idx !== -1) {
        state.savings[idx] = { ...state.savings[idx], ...updatedGoal, id };
        save();
      }
    },
    deleteSavingsGoal: function(id) {
      state.savings = state.savings.filter(s => s.id !== id);
      save();
    },

    // Debts CRUD
    addDebt: function(debt) {
      const newDebt = {
        id: 'deb-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
        name: debt.name || 'Debt Name',
        principal: Number(debt.principal) || 0,
        currentBalance: Number(debt.currentBalance) || Number(debt.principal) || 0,
        interestRate: Number(debt.interestRate) || 0,
        minPayment: Number(debt.minPayment) || 0,
        type: debt.type || 'i_owe'
      };
      state.debts.push(newDebt);
      save();
      return newDebt;
    },
    updateDebt: function(id, updatedDebt) {
      const idx = state.debts.findIndex(d => d.id === id);
      if (idx !== -1) {
        state.debts[idx] = { ...state.debts[idx], ...updatedDebt, id };
        save();
      }
    },
    deleteDebt: function(id) {
      state.debts = state.debts.filter(d => d.id !== id);
      save();
    },

    // Database Utilities
    importData: function(jsonDataString) {
      try {
        const parsed = JSON.parse(jsonDataString);
        if (parsed.settings && parsed.incomes && parsed.expenses && parsed.savings && parsed.debts) {
          state = parsed;
          save();
          return true;
        }
        return false;
      } catch (e) {
        console.error("Import failed: invalid json schema", e);
        return false;
      }
    },
    resetToDefaults: function() {
      state = clone(defaultData);
      save();
    },
    clearAll: function() {
      state = {
        settings: { currency: '$', userName: 'User', theme: 'dark' },
        budgets: {},
        incomes: [],
        expenses: [],
        savings: [],
        debts: []
      };
      save();
    },

    // PIN Management (stored in a separate key for isolation)
    PIN_KEY: 'antigravity_finance_pin',
    getPin: function() {
      return localStorage.getItem('antigravity_finance_pin') || null;
    },
    setPin: function(hashedPin) {
      localStorage.setItem('antigravity_finance_pin', hashedPin);
    },
    removePin: function() {
      localStorage.removeItem('antigravity_finance_pin');
    },
    hasPin: function() {
      return !!localStorage.getItem('antigravity_finance_pin');
    }
  };
})();
