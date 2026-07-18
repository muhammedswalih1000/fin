/**
 * Sali Finance - Core Application controller
 * Manages DOM rendering, page routing, Chart.js views, form validation, and debt planning algorithms.
 */

window.App = (function() {
  // Global Chart cache to prevent overlaps
  const charts = {
    cashFlow: null,
    incomeCategory: null,
    expenseCategory: null
  };

  // State filtering
  let activeTab = 'dashboard';
  let expenseCategoryFilter = 'All';

  // Format currency helper
  function formatCurrency(amount) {
    const settings = window.FinanceStore.getSettings();
    return settings.currency + Number(amount).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  // Toast notifications
  function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    let icon = 'info';
    if (type === 'success') icon = 'check-circle';
    if (type === 'error') icon = 'alert-triangle';

    toast.innerHTML = `
      <i data-lucide="${icon}"></i>
      <span>${message}</span>
    `;
    
    container.appendChild(toast);
    
    // Compile lucide icons for the toast
    if (window.lucide) {
      window.lucide.createIcons({
        attrs: { class: 'lucide-icon' },
        nameAttr: 'data-lucide'
      });
    }

    setTimeout(() => {
      toast.style.opacity = '0';
      setTimeout(() => {
        toast.remove();
      }, 300);
    }, 3000);
  }

  // Initial Router Setup
  function initRouter() {
    const navItems = document.querySelectorAll('.nav-item');
    navItems.forEach(item => {
      item.addEventListener('click', function(e) {
        e.preventDefault();
        const page = this.getAttribute('data-page');
        switchPage(page);
      });
    });

    // Handle initial hash routing
    const hash = window.location.hash.replace('#', '');
    if (hash && ['dashboard', 'income', 'expenses', 'savings', 'debt', 'settings'].includes(hash)) {
      switchPage(hash);
    } else {
      switchPage('dashboard');
    }
  }

  function switchPage(pageId) {
    activeTab = pageId;
    window.location.hash = pageId;

    // Toggle nav active state
    document.querySelectorAll('.nav-item').forEach(item => {
      if (item.getAttribute('data-page') === pageId) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
      }
    });

    // Toggle pages visibility
    document.querySelectorAll('.page-section').forEach(section => {
      if (section.id === `page-${pageId}`) {
        section.classList.add('active');
      } else {
        section.classList.remove('active');
      }
    });

    // Render corresponding page content
    renderPage(pageId);
  }

  function renderPage(pageId) {
    // Refresh Lucide icons on page swap
    if (window.lucide) {
      window.lucide.createIcons();
    }

    switch (pageId) {
      case 'dashboard':
        renderDashboard();
        break;
      case 'income':
        renderIncome();
        break;
      case 'expenses':
        renderExpenses();
        break;
      case 'savings':
        renderSavings();
        break;
      case 'debt':
        renderDebt();
        break;
      case 'settings':
        renderSettings();
        break;
    }
  }

  // Dashboard Page Rendering
  function renderDashboard() {
    const data = window.FinanceStore.getState();
    const settings = data.settings;
    
    // Setup Top bar name and avatar
    document.getElementById('sidebarName').textContent = settings.userName;
    document.getElementById('welcomeGreeting').textContent = `Hello, ${settings.userName.split(' ')[0]}`;
    document.getElementById('sidebarAvatar').textContent = settings.userName.split(' ').map(n => n[0]).join('').toUpperCase();
    
    // Set current date string
    const now = new Date();
    document.getElementById('topBarDate').textContent = now.toLocaleDateString(undefined, {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });

    // Calculations
    const monthlyIncome = data.incomes
      .filter(i => i.frequency === 'monthly' || (i.frequency === 'one-time' && i.date.startsWith(now.toISOString().substring(0, 7))))
      .reduce((sum, item) => sum + item.amount, 0);

    const monthlyExpenses = data.expenses
      .filter(e => e.date.startsWith(now.toISOString().substring(0, 7)))
      .reduce((sum, item) => sum + item.amount, 0);

    const totalSavings = data.savings.reduce((sum, item) => sum + item.saved, 0);
    
    const debtsOwed = data.debts.filter(d => d.type === 'i_owe').reduce((sum, item) => sum + item.currentBalance, 0);
    const debtsReceivable = data.debts.filter(d => d.type === 'owed_to_me').reduce((sum, item) => sum + item.currentBalance, 0);
    
    const netWorth = totalSavings + debtsReceivable - debtsOwed;

    // Render KPIs
    document.getElementById('kpiNetWorth').textContent = formatCurrency(netWorth);
    document.getElementById('kpiIncome').textContent = formatCurrency(monthlyIncome);
    document.getElementById('kpiExpenses').textContent = formatCurrency(monthlyExpenses);
    document.getElementById('kpiSavings').textContent = formatCurrency(totalSavings);

    // Apply color styling to Net Worth
    const kpiNetWorth = document.getElementById('kpiNetWorth');
    if (netWorth < 0) {
      kpiNetWorth.style.color = 'var(--color-expense)';
    } else {
      kpiNetWorth.style.color = ''; // Default light color
    }

    // Render Dashboard Budgets
    const budgetsContainer = document.getElementById('dashboardBudgetsContainer');
    budgetsContainer.innerHTML = '';
    
    const categories = Object.keys(data.budgets);
    if (categories.length === 0) {
      budgetsContainer.innerHTML = `<p style="color: var(--text-muted); font-size: 0.9rem;">No budgets configured. Click gear to set limits.</p>`;
    } else {
      categories.forEach(cat => {
        const limit = data.budgets[cat];
        const spent = data.expenses
          .filter(e => e.category === cat && e.date.startsWith(now.toISOString().substring(0, 7)))
          .reduce((sum, e) => sum + e.amount, 0);
        
        const pct = limit > 0 ? Math.min((spent / limit) * 100, 100) : 0;
        
        let barClass = 'accent';
        let alertText = '';
        if (pct >= 100) {
          barClass = 'expense';
          alertText = `<span class="budget-warning">Exceeded!</span>`;
        } else if (pct >= 80) {
          barClass = 'debt'; // Amber
          alertText = `<span style="color: var(--color-debt); font-weight: 500;">Warning</span>`;
        }

        const budgetRow = document.createElement('div');
        budgetRow.className = 'budget-row';
        budgetRow.innerHTML = `
          <div class="budget-meta">
            <span class="budget-cat-name">${cat}</span>
            <div style="display: flex; gap: 0.5rem; align-items: center;">
              ${alertText}
              <span class="budget-cat-values">${formatCurrency(spent)} / ${formatCurrency(limit)}</span>
            </div>
          </div>
          <div class="progress-container">
            <div class="progress-bar-bg">
              <div class="progress-bar-fill ${barClass}" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
        budgetsContainer.appendChild(budgetRow);
      });
    }

    // Render Recent Transactions
    const recentTable = document.getElementById('recentTransactionsTableBody');
    recentTable.innerHTML = '';
    
    // Map Incomes & Expenses to Transaction objects
    const txList = [
      ...data.incomes.map(i => ({ type: 'income', source: i.source, category: i.category, date: i.date, amount: i.amount })),
      ...data.expenses.map(e => ({ type: 'expense', source: e.category, category: e.category, date: e.date, amount: -e.amount, description: e.description }))
    ];

    // Sort descending by date
    txList.sort((a, b) => new Date(b.date) - new Date(a.date));
    const recentTx = txList.slice(0, 5);

    if (recentTx.length === 0) {
      recentTable.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted);">No transactions recorded.</td></tr>`;
    } else {
      recentTx.forEach(tx => {
        const row = document.createElement('tr');
        const badgeClass = tx.type === 'income' ? 'badge-income' : 'badge-expense';
        const formattedAmt = tx.type === 'income' ? `+${formatCurrency(tx.amount)}` : `-${formatCurrency(Math.abs(tx.amount))}`;
        const colorStyle = tx.type === 'income' ? 'color: var(--color-income); font-weight:600;' : 'color: var(--color-expense); font-weight:600;';

        row.innerHTML = `
          <td><span style="font-weight: 500;">${tx.source}</span></td>
          <td><span class="badge ${badgeClass}">${tx.type}</span></td>
          <td><span style="color: var(--text-secondary);">${tx.description || tx.category}</span></td>
          <td>${tx.date}</td>
          <td style="${colorStyle}">${formattedAmt}</td>
        `;
        recentTable.appendChild(row);
      });
    }

    // Render Dashboard Charts (grouped monthly income vs expense)
    renderCashFlowChart(data);
  }

  // Dashboard Cash Flow Chart
  function renderCashFlowChart(data) {
    const ctx = document.getElementById('cashFlowChart');
    if (!ctx) return;

    if (charts.cashFlow) {
      charts.cashFlow.destroy();
    }

    // Process last 6 months aggregates
    const months = [];
    const incomes = [];
    const expenses = [];
    const netFlow = [];

    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthStr = d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
      const monthKey = d.toISOString().substring(0, 7);
      months.push(monthStr);

      // Aggregate
      const incTotal = data.incomes
        .filter(inc => {
          if (inc.frequency === 'monthly') return true;
          return inc.date.startsWith(monthKey);
        })
        .reduce((sum, inc) => sum + inc.amount, 0);

      const expTotal = data.expenses
        .filter(exp => exp.date.startsWith(monthKey))
        .reduce((sum, exp) => sum + exp.amount, 0);

      incomes.push(incTotal);
      expenses.push(expTotal);
      netFlow.push(incTotal - expTotal);
    }

    charts.cashFlow = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: months,
        datasets: [
          {
            label: 'Income',
            data: incomes,
            backgroundColor: 'rgba(16, 185, 129, 0.65)',
            borderColor: '#10b981',
            borderWidth: 1,
            borderRadius: 4
          },
          {
            label: 'Expenses',
            data: expenses,
            backgroundColor: 'rgba(244, 63, 94, 0.65)',
            borderColor: '#f43f5e',
            borderWidth: 1,
            borderRadius: 4
          },
          {
            label: 'Net Flow',
            data: netFlow,
            type: 'line',
            borderColor: '#a855f7',
            backgroundColor: 'transparent',
            pointBackgroundColor: '#a855f7',
            pointRadius: 4,
            tension: 0.35,
            borderWidth: 2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'top',
            labels: { color: '#9ca3af', font: { family: 'Inter' } }
          },
          tooltip: {
            callbacks: {
              label: function(context) {
                return context.dataset.label + ': ' + formatCurrency(context.raw);
              }
            }
          }
        },
        scales: {
          x: {
            grid: { color: 'rgba(255, 255, 255, 0.05)' },
            ticks: { color: '#9ca3af', font: { family: 'Inter' } }
          },
          y: {
            grid: { color: 'rgba(255, 255, 255, 0.05)' },
            ticks: {
              color: '#9ca3af',
              font: { family: 'Inter' },
              callback: function(val) { return data.settings.currency + val; }
            }
          }
        }
      }
    });
  }

  // Income Page Rendering
  function renderIncome() {
    const data = window.FinanceStore.getState();
    const now = new Date();
    
    // Total monthly income
    const monthlyIncome = data.incomes
      .filter(i => i.frequency === 'monthly' || (i.frequency === 'one-time' && i.date.startsWith(now.toISOString().substring(0, 7))))
      .reduce((sum, item) => sum + item.amount, 0);

    document.getElementById('incomeTotalVal').textContent = formatCurrency(monthlyIncome);

    // Populate Category Pie Chart
    renderIncomeCategoryChart(data);

    // Populate Table
    const tableBody = document.getElementById('incomeTableBody');
    tableBody.innerHTML = '';

    if (data.incomes.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 2rem;">No income records. Click "Add Income" to start tracking.</td></tr>`;
    } else {
      data.incomes.forEach(inc => {
        const row = document.createElement('tr');
        row.innerHTML = `
          <td><span style="font-weight: 600;">${inc.source}</span></td>
          <td><span class="badge badge-income">${inc.category}</span></td>
          <td><span style="text-transform: capitalize;">${inc.frequency}</span></td>
          <td>${inc.date}</td>
          <td style="color: var(--color-income); font-weight: 600;">${formatCurrency(inc.amount)}</td>
          <td style="text-align: right; white-space: nowrap;">
            <button class="btn btn-icon-only" onclick="App.editIncome('${inc.id}')" title="Edit">
              <i data-lucide="edit-3" style="width: 14px; height: 14px;"></i>
            </button>
            <button class="btn btn-icon-only btn-danger" onclick="App.deleteIncome('${inc.id}')" title="Delete" style="margin-left: 0.25rem;">
              <i data-lucide="trash-2" style="width: 14px; height: 14px;"></i>
            </button>
          </td>
        `;
        tableBody.appendChild(row);
      });
    }

    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  function renderIncomeCategoryChart(data) {
    const ctx = document.getElementById('incomeCategoryChart');
    if (!ctx) return;

    if (charts.incomeCategory) {
      charts.incomeCategory.destroy();
    }

    const categories = {};
    data.incomes.forEach(i => {
      categories[i.category] = (categories[i.category] || 0) + i.amount;
    });

    const labels = Object.keys(categories);
    const amounts = Object.values(categories);

    if (labels.length === 0) {
      labels.push('No data');
      amounts.push(1);
    }

    charts.incomeCategory = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data: amounts,
          backgroundColor: [
            'rgba(16, 185, 129, 0.7)',
            'rgba(59, 130, 246, 0.7)',
            'rgba(245, 158, 9, 0.7)',
            'rgba(168, 85, 247, 0.7)',
            'rgba(244, 63, 94, 0.7)'
          ],
          borderColor: 'rgba(255, 255, 255, 0.08)',
          borderWidth: 1
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#9ca3af', font: { family: 'Inter', size: 10 } }
          }
        }
      }
    });
  }

  // Expenses Page Rendering
  function renderExpenses() {
    const data = window.FinanceStore.getState();
    const now = new Date();

    const monthlyExpenses = data.expenses
      .filter(e => e.date.startsWith(now.toISOString().substring(0, 7)))
      .reduce((sum, item) => sum + item.amount, 0);

    document.getElementById('expenseTotalVal').textContent = formatCurrency(monthlyExpenses);

    // Populate categories filter
    const categoriesSet = new Set(data.expenses.map(e => e.category));
    const filter = document.getElementById('expenseCategoryFilter');
    
    // Save current selected value
    const selectedVal = expenseCategoryFilter;
    filter.innerHTML = '<option value="All">All Categories</option>';
    categoriesSet.forEach(cat => {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat;
      filter.appendChild(opt);
    });
    filter.value = selectedVal;

    // Render Doughnut Chart
    renderExpenseCategoryChart(data);

    // Render Expenses Table
    const tableBody = document.getElementById('expenseTableBody');
    tableBody.innerHTML = '';

    const filteredExpenses = data.expenses.filter(e => {
      if (expenseCategoryFilter === 'All') return true;
      return e.category === expenseCategoryFilter;
    });

    // Sort by date descending
    filteredExpenses.sort((a, b) => new Date(b.date) - new Date(a.date));

    if (filteredExpenses.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 2rem;">No expense logs found.</td></tr>`;
    } else {
      filteredExpenses.forEach(exp => {
        const row = document.createElement('tr');
        row.innerHTML = `
          <td><span class="badge badge-expense">${exp.category}</span></td>
          <td><span style="font-weight: 500;">${exp.description || '-'}</span></td>
          <td>${exp.date}</td>
          <td style="color: var(--color-expense); font-weight: 600;">${formatCurrency(exp.amount)}</td>
          <td style="text-align: right; white-space: nowrap;">
            <button class="btn btn-icon-only" onclick="App.editExpense('${exp.id}')" title="Edit">
              <i data-lucide="edit-3" style="width: 14px; height: 14px;"></i>
            </button>
            <button class="btn btn-icon-only btn-danger" onclick="App.deleteExpense('${exp.id}')" title="Delete" style="margin-left: 0.25rem;">
              <i data-lucide="trash-2" style="width: 14px; height: 14px;"></i>
            </button>
          </td>
        `;
        tableBody.appendChild(row);
      });
    }

    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  function filterExpenses() {
    const filter = document.getElementById('expenseCategoryFilter');
    expenseCategoryFilter = filter.value;
    renderExpenses();
  }

  function renderExpenseCategoryChart(data) {
    const ctx = document.getElementById('expenseCategoryChart');
    if (!ctx) return;

    if (charts.expenseCategory) {
      charts.expenseCategory.destroy();
    }

    const categories = {};
    data.expenses.forEach(e => {
      categories[e.category] = (categories[e.category] || 0) + e.amount;
    });

    const labels = Object.keys(categories);
    const amounts = Object.values(categories);

    if (labels.length === 0) {
      labels.push('No data');
      amounts.push(1);
    }

    charts.expenseCategory = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data: amounts,
          backgroundColor: [
            'rgba(244, 63, 94, 0.7)',
            'rgba(245, 158, 9, 0.7)',
            'rgba(16, 185, 129, 0.7)',
            'rgba(59, 130, 246, 0.7)',
            'rgba(168, 85, 247, 0.7)',
            'rgba(236, 72, 153, 0.7)',
            'rgba(6, 182, 212, 0.7)'
          ],
          borderColor: 'rgba(255, 255, 255, 0.08)',
          borderWidth: 1
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#9ca3af', font: { family: 'Inter', size: 10 } }
          }
        }
      }
    });
  }

  // Savings Page Rendering
  function renderSavings() {
    const data = window.FinanceStore.getState();
    const grid = document.getElementById('savingsGoalsGrid');
    grid.innerHTML = '';

    if (data.savings.length === 0) {
      grid.innerHTML = `
        <div class="glass-card" style="grid-column: 1 / -1; text-align: center; padding: 3rem;">
          <i data-lucide="piggy-bank" style="width: 48px; height: 48px; color: var(--text-muted); margin-bottom: 1rem;"></i>
          <h3 style="margin-bottom: 0.5rem;">No Savings Goals Created</h3>
          <p style="color: var(--text-muted); font-size: 0.9rem; margin-bottom: 1.5rem;">Create goals to set aside and visualize funds for specific milestones.</p>
          <button class="btn btn-primary" onclick="App.openModal('savingsModal')">Create Savings Goal</button>
        </div>
      `;
    } else {
      data.savings.forEach(goal => {
        const pct = goal.target > 0 ? Math.min((goal.saved / goal.target) * 100, 100) : 0;
        
        // Calculate radial circumference for the SVG path (r=38, C=2*pi*r ≈ 238.76)
        const C = 238.76;
        const offset = C - (pct / 100) * C;

        // Auto-calculate deadlines & weekly/monthly speed target
        let targetText = '';
        if (goal.deadline) {
          const deadlineDate = new Date(goal.deadline);
          const diffMs = deadlineDate - new Date();
          const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
          const diffMonths = (deadlineDate.getFullYear() - new Date().getFullYear()) * 12 + (deadlineDate.getMonth() - new Date().getMonth());
          const remainingAmt = Math.max(0, goal.target - goal.saved);

          if (remainingAmt > 0) {
            if (diffDays > 0) {
              const monthlyRate = diffMonths > 0 ? remainingAmt / diffMonths : remainingAmt;
              targetText = `Target: save <strong>${formatCurrency(monthlyRate)}</strong>/mo to hit deadline in ${diffDays} days.`;
            } else {
              targetText = `<span style="color: var(--color-expense);">Deadline passed.</span>`;
            }
          } else {
            targetText = `<span style="color: var(--color-income); font-weight: 600;">Goal Achieved! 🎉</span>`;
          }
        } else {
          targetText = goal.saved >= goal.target ? `<span style="color: var(--color-income); font-weight: 600;">Goal Achieved! 🎉</span>` : 'No target deadline configured.';
        }

        const card = document.createElement('div');
        card.className = `glass-card goal-card accent-${goal.color}`;
        card.innerHTML = `
          <div class="card-header-actions" style="margin-bottom: 0.5rem;">
            <h3 class="card-title">${goal.name}</h3>
            <div style="display: flex; gap: 0.25rem;">
              <button class="btn btn-icon-only" onclick="App.editSavings('${goal.id}')" title="Edit Goal">
                <i data-lucide="edit-3" style="width: 12px; height: 12px;"></i>
              </button>
              <button class="btn btn-icon-only btn-danger" onclick="App.deleteSavings('${goal.id}')" title="Delete Goal">
                <i data-lucide="trash-2" style="width: 12px; height: 12px;"></i>
              </button>
            </div>
          </div>
          
          <div class="goal-ring-container">
            <svg class="goal-ring-svg" viewBox="0 0 90 90">
              <circle class="goal-ring-circle-bg" cx="45" cy="45" r="38"></circle>
              <circle class="goal-ring-circle-fill ${goal.color}" cx="45" cy="45" r="38" 
                stroke-dasharray="${C}" stroke-dashoffset="${offset}"></circle>
            </svg>
            <div class="goal-ring-text">${Math.round(pct)}%</div>
          </div>

          <div style="text-align: center; margin-bottom: 1rem;">
            <span style="font-size: 1.15rem; font-weight: 700;">${formatCurrency(goal.saved)}</span>
            <span style="color: var(--text-muted); font-size: 0.85rem;"> / ${formatCurrency(goal.target)}</span>
          </div>

          <p style="font-size: 0.8rem; color: var(--text-secondary); text-align: center; margin-top: auto; padding-top: 0.5rem; border-top: 1px solid var(--border-color);">
            ${targetText}
          </p>
        `;
        grid.appendChild(card);
      });
    }

    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  // Debt Page Rendering
  function renderDebt() {
    const data = window.FinanceStore.getState();

    // Calculations
    const debtsOwed = data.debts.filter(d => d.type === 'i_owe').reduce((sum, item) => sum + item.currentBalance, 0);
    const debtsReceivable = data.debts.filter(d => d.type === 'owed_to_me').reduce((sum, item) => sum + item.currentBalance, 0);
    const netDebt = debtsOwed - debtsReceivable;

    document.getElementById('debtTotalOwed').textContent = formatCurrency(debtsOwed);
    document.getElementById('debtTotalReceivable').textContent = formatCurrency(debtsReceivable);
    
    const netDebtEl = document.getElementById('debtNetBalance');
    netDebtEl.textContent = formatCurrency(Math.abs(netDebt));
    if (netDebt > 0) {
      netDebtEl.style.color = 'var(--color-expense)';
      netDebtEl.textContent += ' (Net Liability)';
    } else {
      netDebtEl.style.color = 'var(--color-income)';
      netDebtEl.textContent += ' (Net Receivable)';
    }

    // Build Table
    const tableBody = document.getElementById('debtTableBody');
    tableBody.innerHTML = '';

    if (data.debts.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 2rem;">No debt or loan accounts tracked.</td></tr>`;
    } else {
      data.debts.forEach(d => {
        const row = document.createElement('tr');
        const badgeClass = d.type === 'i_owe' ? 'badge-expense' : 'badge-income';
        const typeText = d.type === 'i_owe' ? 'Liability (You Owe)' : 'Receivable (Owed to you)';
        const amountStyle = d.type === 'i_owe' ? 'color: var(--color-expense); font-weight:600;' : 'color: var(--color-income); font-weight:600;';

        row.innerHTML = `
          <td><span style="font-weight:600;">${d.name}</span></td>
          <td><span class="badge ${badgeClass}">${typeText}</span></td>
          <td style="${amountStyle}">${formatCurrency(d.currentBalance)}</td>
          <td>${d.interestRate}% APY</td>
          <td>${formatCurrency(d.minPayment)}/mo</td>
          <td style="text-align: right; white-space: nowrap;">
            <button class="btn btn-icon-only" onclick="App.editDebt('${d.id}')" title="Edit">
              <i data-lucide="edit-3" style="width: 14px; height: 14px;"></i>
            </button>
            <button class="btn btn-icon-only btn-danger" onclick="App.deleteDebt('${d.id}')" title="Delete" style="margin-left: 0.25rem;">
              <i data-lucide="trash-2" style="width: 14px; height: 14px;"></i>
            </button>
          </td>
        `;
        tableBody.appendChild(row);
      });
    }

    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  // Debt Payoff Planner Simulation
  function calculateDebtPayoff() {
    const data = window.FinanceStore.getState();
    const strategy = document.getElementById('debtStrategy').value;
    const extraContribution = Number(document.getElementById('debtExtraPay').value) || 0;

    // Filter debts to only include what the user owes
    const debts = data.debts.filter(d => d.type === 'i_owe' && d.currentBalance > 0);

    if (debts.length === 0) {
      const resultBox = document.getElementById('debtPlanResult');
      resultBox.style.display = 'block';
      resultBox.innerHTML = `<p style="color: var(--color-income); font-weight: 500;">Congratulations! You have no outstanding debt liabilities to plan for.</p>`;
      return;
    }

    // Run strategy payoff simulations
    const resultBox = document.getElementById('debtPlanResult');
    resultBox.style.display = 'block';

    // 1. Simulation with Extra Payment
    const extraResult = runSimulation(debts, extraContribution, strategy);
    // 2. Simulation with Minimum Payments only (No extra contribution)
    const minOnlyResult = runSimulation(debts, 0, strategy);

    if (extraResult.error) {
      resultBox.innerHTML = `<p style="color: var(--color-expense); font-weight: 600;">Error: ${extraResult.error}</p>`;
      return;
    }

    if (minOnlyResult.error) {
      // Minimum payments can fail if interest accrues faster than the min payment. We handles that below.
      minOnlyResult.months = 360;
      minOnlyResult.totalInterest = 'Infinite';
    }

    // Display Strategy Overview Cards
    const monthsSaved = minOnlyResult.months - extraResult.months;
    const interestSaved = minOnlyResult.totalInterest === 'Infinite' ? 'Massive' : (minOnlyResult.totalInterest - extraResult.totalInterest);
    const formattedInterestSaved = typeof interestSaved === 'number' ? formatCurrency(interestSaved) : 'Infinite';
    const targetDate = new Date();
    targetDate.setMonth(targetDate.getMonth() + extraResult.months);
    const formattedTargetDate = targetDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

    let savingsMarkup = '';
    if (extraContribution > 0) {
      savingsMarkup = `
        <div class="glass-card accent-income" style="padding: 1rem;">
          <span style="font-size: 0.8rem; text-transform: uppercase; color: var(--text-secondary);">Interest Saved</span>
          <div style="font-size: 1.5rem; font-weight: 700; color: var(--color-income); margin-top:0.25rem;">${formattedInterestSaved}</div>
        </div>
        <div class="glass-card accent-purple" style="padding: 1rem;">
          <span style="font-size: 0.8rem; text-transform: uppercase; color: var(--text-secondary);">Debt-Free ${monthsSaved > 0 ? 'Sooner' : ''}</span>
          <div style="font-size: 1.5rem; font-weight: 700; color: var(--color-accent); margin-top:0.25rem;">${extraResult.months} Months</div>
          <span style="font-size: 0.75rem; color: var(--text-muted);">${monthsSaved > 0 ? `Saved ${monthsSaved} months!` : 'At min payment limit'}</span>
        </div>
      `;
    }

    resultBox.innerHTML = `
      <h3 style="font-size: 1.1rem; font-weight:600; margin-bottom:1rem; color:#fff;">Payoff Strategy: ${strategy === 'avalanche' ? 'Avalanche' : 'Snowball'}</h3>
      <div class="three-col-grid" style="margin-bottom: 1.5rem;">
        <div class="glass-card accent-debt" style="padding: 1rem;">
          <span style="font-size: 0.8rem; text-transform: uppercase; color: var(--text-secondary);">Est. Debt Free Date</span>
          <div style="font-size: 1.5rem; font-weight: 700; color: var(--color-debt); margin-top:0.25rem;">${formattedTargetDate}</div>
          <span style="font-size: 0.75rem; color: var(--text-muted);">${extraResult.months} months from now</span>
        </div>
        ${savingsMarkup}
      </div>

      <h4 style="font-size: 0.9rem; font-weight: 600; text-transform: uppercase; color: var(--text-secondary); margin-bottom: 0.75rem;">Payoff Sequence Details</h4>
      <div class="table-wrapper">
        <table class="data-table" style="font-size: 0.85rem;">
          <thead>
            <tr>
              <th>Order</th>
              <th>Debt Name</th>
              <th>Payoff Target Month</th>
              <th>Total Interest Paid</th>
            </tr>
          </thead>
          <tbody>
            ${extraResult.payoffSequence.map((seq, index) => `
              <tr>
                <td><span class="badge badge-accent">${index + 1}</span></td>
                <td><strong>${seq.name}</strong></td>
                <td>Month ${seq.payoffMonth} (${new Date(new Date().setMonth(new Date().getMonth() + seq.payoffMonth)).toLocaleDateString(undefined, {month:'short', year:'numeric'})})</td>
                <td>${formatCurrency(seq.interestPaid)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // Payoff simulation engine
  function runSimulation(originalDebts, extraPay, strategy) {
    // Clone debts to avoid modifying original state
    const debts = originalDebts.map(d => ({
      name: d.name,
      balance: d.currentBalance,
      rate: d.interestRate,
      min: d.minPayment,
      interestPaid: 0
    }));

    // Calculate initial min payments
    const minPaymentsSum = debts.reduce((sum, d) => sum + d.min, 0);
    let totalMonthlyBudget = minPaymentsSum + extraPay;

    let months = 0;
    let totalInterest = 0;
    const payoffSequence = [];
    const activeDebtsOrder = [];

    // Sort debts according to selected strategy
    function sortDebts() {
      if (strategy === 'avalanche') {
        // Highest interest rate first
        debts.sort((a, b) => b.rate - a.rate);
      } else {
        // Lowest balance first (Snowball)
        debts.sort((a, b) => a.balance - b.balance);
      }
    }

    // Track active target debt
    sortDebts();

    while (debts.some(d => d.balance > 0) && months < 360) {
      months++;
      let extraPool = extraPay;
      
      // Sort in case balances changed (for snowball balance tracking)
      sortDebts();

      // 1. Accrue Monthly Interest & Pay Minimums
      let interestGrewFasterThanBudget = true;
      let totalInterestAccrued = 0;

      for (let i = 0; i < debts.length; i++) {
        const d = debts[i];
        if (d.balance <= 0) continue;

        const monthlyRate = (d.rate / 100) / 12;
        const interest = d.balance * monthlyRate;
        d.balance += interest;
        d.interestPaid += interest;
        totalInterest += interest;
        totalInterestAccrued += interest;

        // Apply Minimum Payment
        const minPay = Math.min(d.min, d.balance);
        d.balance -= minPay;

        if (d.balance <= 0) {
          // Rollover leftover min payment to extraPool
          extraPool += (d.min - minPay);
          payoffSequence.push({ name: d.name, payoffMonth: months, interestPaid: d.interestPaid });
        }
      }

      // Check if minimum payments alone are not enough to even cover monthly interest
      if (totalInterestAccrued < totalMonthlyBudget) {
        interestGrewFasterThanBudget = false;
      }

      if (interestGrewFasterThanBudget && extraPay === 0) {
        return { error: "Interest is growing faster than minimum payments. Debts will never be paid off under minimum payments." };
      }

      // 2. Distribute Extra Pool (snowball) onto target debt
      sortDebts(); // Re-sort to find the highest priority unpaid debt
      for (let i = 0; i < debts.length; i++) {
        const d = debts[i];
        if (d.balance <= 0) continue;

        if (extraPool > 0) {
          const appliedPay = Math.min(extraPool, d.balance);
          d.balance -= appliedPay;
          extraPool -= appliedPay;

          if (d.balance <= 0) {
            // Further rollover
            payoffSequence.push({ name: d.name, payoffMonth: months, interestPaid: d.interestPaid });
          }
        }
      }
    }

    if (months >= 360) {
      return { error: "Simulation exceeded 30 years. Please review interest rates or increase monthly contributions." };
    }

    return {
      months: months,
      totalInterest: totalInterest,
      payoffSequence: payoffSequence
    };
  }

  // Settings Page Logic
  function renderSettings() {
    const settings = window.FinanceStore.getSettings();
    document.getElementById('settingsCurrency').value = settings.currency;
    document.getElementById('settingsName').value = settings.userName;
  }

  function saveSettings() {
    const currency = document.getElementById('settingsCurrency').value;
    const name = document.getElementById('settingsName').value || 'User';

    window.FinanceStore.updateSettings({ currency: currency, userName: name });
    
    // Update display items immediately
    document.getElementById('sidebarName').textContent = name;
    document.getElementById('welcomeGreeting').textContent = `Hello, ${name.split(' ')[0]}`;
    document.getElementById('sidebarAvatar').textContent = name.split(' ').map(n => n[0]).join('').toUpperCase();
  }

  // Modals Controller
  function openModal(modalId, editId = null) {
    const overlay = document.getElementById(modalId);
    if (!overlay) return;

    overlay.classList.add('active');

    // Handle Pre-fills for edits
    if (editId) {
      if (modalId === 'incomeModal') {
        const item = window.FinanceStore.getIncomes().find(i => i.id === editId);
        if (item) {
          document.getElementById('incomeModalTitle').textContent = 'Edit Income Source';
          document.getElementById('incomeId').value = item.id;
          document.getElementById('incomeSource').value = item.source;
          document.getElementById('incomeAmount').value = item.amount;
          document.getElementById('incomeCategory').value = item.category;
          document.getElementById('incomeFrequency').value = item.frequency;
          document.getElementById('incomeDate').value = item.date;
        }
      } else if (modalId === 'expenseModal') {
        const item = window.FinanceStore.getExpenses().find(e => e.id === editId);
        if (item) {
          document.getElementById('expenseModalTitle').textContent = 'Edit Expense Log';
          document.getElementById('expenseId').value = item.id;
          document.getElementById('expenseCategory').value = item.category;
          document.getElementById('expenseAmount').value = item.amount;
          document.getElementById('expenseDate').value = item.date;
          document.getElementById('expenseDesc').value = item.description;
        }
      } else if (modalId === 'savingsModal') {
        const item = window.FinanceStore.getSavings().find(s => s.id === editId);
        if (item) {
          document.getElementById('savingsModalTitle').textContent = 'Edit Savings Goal';
          document.getElementById('savingsId').value = item.id;
          document.getElementById('savingsName').value = item.name;
          document.getElementById('savingsTarget').value = item.target;
          document.getElementById('savingsSaved').value = item.saved;
          document.getElementById('savingsDeadline').value = item.deadline;
          document.getElementById('savingsColor').value = item.color;
        }
      } else if (modalId === 'debtModal') {
        const item = window.FinanceStore.getDebts().find(d => d.id === editId);
        if (item) {
          document.getElementById('debtModalTitle').textContent = 'Edit Debt Account';
          document.getElementById('debtId').value = item.id;
          document.getElementById('debtName').value = item.name;
          document.getElementById('debtPrincipal').value = item.principal;
          document.getElementById('debtBalance').value = item.currentBalance;
          document.getElementById('debtRate').value = item.interestRate;
          document.getElementById('debtMinPay').value = item.minPayment;
          document.getElementById('debtType').value = item.type;
        }
      }
    } else {
      // Reset standard default form values
      if (modalId === 'incomeModal') {
        document.getElementById('incomeModalTitle').textContent = 'Add Income Source';
        document.getElementById('incomeForm').reset();
        document.getElementById('incomeId').value = '';
        document.getElementById('incomeDate').value = new Date().toISOString().split('T')[0];
      } else if (modalId === 'expenseModal') {
        document.getElementById('expenseModalTitle').textContent = 'Log Expense';
        document.getElementById('expenseForm').reset();
        document.getElementById('expenseId').value = '';
        document.getElementById('expenseDate').value = new Date().toISOString().split('T')[0];
      } else if (modalId === 'savingsModal') {
        document.getElementById('savingsModalTitle').textContent = 'Create Savings Goal';
        document.getElementById('savingsForm').reset();
        document.getElementById('savingsId').value = '';
        document.getElementById('savingsSaved').value = 0;
      } else if (modalId === 'debtModal') {
        document.getElementById('debtModalTitle').textContent = 'Add Debt Record';
        document.getElementById('debtForm').reset();
        document.getElementById('debtId').value = '';
      } else if (modalId === 'budgetModal') {
        populateBudgetModalCategories();
      }
    }
  }

  function closeModal(modalId) {
    const overlay = document.getElementById(modalId);
    if (overlay) overlay.classList.remove('active');
  }

  // Populate budget category picker
  function populateBudgetModalCategories() {
    const select = document.getElementById('budgetCategory');
    select.innerHTML = '';
    
    // Static set + dynamic categories from actual expenses
    const defaultCats = ['Rent', 'Groceries', 'Dining Out', 'Utilities', 'Shopping', 'Transport', 'Entertainment', 'Insurance', 'Other'];
    const expenseCats = Array.from(new Set(window.FinanceStore.getExpenses().map(e => e.category)));
    
    const combinedCats = Array.from(new Set([...defaultCats, ...expenseCats]));
    combinedCats.forEach(cat => {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat;
      select.appendChild(opt);
    });

    handleBudgetCategoryChange();
  }

  function handleBudgetCategoryChange() {
    const cat = document.getElementById('budgetCategory').value;
    const currentLimit = window.FinanceStore.getBudgets()[cat] || 0;
    document.getElementById('budgetLimit').value = currentLimit;
  }

  // Form Submissions
  function handleIncomeSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('incomeId').value;
    const data = {
      source: document.getElementById('incomeSource').value,
      amount: Number(document.getElementById('incomeAmount').value),
      category: document.getElementById('incomeCategory').value,
      frequency: document.getElementById('incomeFrequency').value,
      date: document.getElementById('incomeDate').value
    };

    if (id) {
      window.FinanceStore.updateIncome(id, data);
      showToast('Income source updated.', 'success');
    } else {
      window.FinanceStore.addIncome(data);
      showToast('Income source added.', 'success');
    }
    
    closeModal('incomeModal');
    renderPage(activeTab);
  }

  function handleExpenseSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('expenseId').value;
    const data = {
      category: document.getElementById('expenseCategory').value,
      amount: Number(document.getElementById('expenseAmount').value),
      date: document.getElementById('expenseDate').value,
      description: document.getElementById('expenseDesc').value
    };

    // Check if category has budget and is near exceeding
    const budgets = window.FinanceStore.getBudgets();
    const catBudget = budgets[data.category];
    
    if (id) {
      window.FinanceStore.updateExpense(id, data);
      showToast('Expense log updated.', 'success');
    } else {
      window.FinanceStore.addExpense(data);
      showToast('Expense logged successfully.', 'success');

      // Check budget alert
      if (catBudget > 0) {
        const now = new Date();
        const spent = window.FinanceStore.getExpenses()
          .filter(e => e.category === data.category && e.date.startsWith(now.toISOString().substring(0, 7)))
          .reduce((sum, e) => sum + e.amount, 0);

        if (spent >= catBudget) {
          showToast(`Budget Alert: Exceeded budget for ${data.category}!`, 'error');
        } else if (spent >= catBudget * 0.85) {
          showToast(`Warning: Spent 85%+ of ${data.category} budget!`, 'info');
        }
      }
    }

    closeModal('expenseModal');
    renderPage(activeTab);
  }

  function handleSavingsSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('savingsId').value;
    const data = {
      name: document.getElementById('savingsName').value,
      target: Number(document.getElementById('savingsTarget').value),
      saved: Number(document.getElementById('savingsSaved').value),
      deadline: document.getElementById('savingsDeadline').value,
      color: document.getElementById('savingsColor').value
    };

    if (id) {
      window.FinanceStore.updateSavingsGoal(id, data);
      showToast('Savings goal updated.', 'success');
    } else {
      window.FinanceStore.addSavingsGoal(data);
      showToast('Savings goal created.', 'success');
    }

    closeModal('savingsModal');
    renderPage(activeTab);
  }

  function handleDebtSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('debtId').value;
    const data = {
      name: document.getElementById('debtName').value,
      principal: Number(document.getElementById('debtPrincipal').value),
      currentBalance: Number(document.getElementById('debtBalance').value),
      interestRate: Number(document.getElementById('debtRate').value),
      minPayment: Number(document.getElementById('debtMinPay').value),
      type: document.getElementById('debtType').value
    };

    if (id) {
      window.FinanceStore.updateDebt(id, data);
      showToast('Debt record updated.', 'success');
    } else {
      window.FinanceStore.addDebt(data);
      showToast('Debt record added.', 'success');
    }

    closeModal('debtModal');
    renderPage(activeTab);
  }

  function handleBudgetSubmit(e) {
    e.preventDefault();
    const cat = document.getElementById('budgetCategory').value;
    const limit = Number(document.getElementById('budgetLimit').value);

    window.FinanceStore.updateBudget(cat, limit > 0 ? limit : null);
    showToast(`Budget for ${cat} updated.`, 'success');
    
    closeModal('budgetModal');
    renderPage(activeTab);
  }

  // Edit / Delete Actions
  function editIncome(id) {
    openModal('incomeModal', id);
  }
  function deleteIncome(id) {
    if (confirm("Are you sure you want to delete this income source?")) {
      window.FinanceStore.deleteIncome(id);
      showToast('Income source deleted.', 'info');
      renderPage(activeTab);
    }
  }

  function editExpense(id) {
    openModal('expenseModal', id);
  }
  function deleteExpense(id) {
    if (confirm("Delete this expense transaction?")) {
      window.FinanceStore.deleteExpense(id);
      showToast('Expense log deleted.', 'info');
      renderPage(activeTab);
    }
  }

  // Savings Goal CRUD Actions
  function editSavings(id) {
    openModal('savingsModal', id);
  }
  function deleteSavings(id) {
    if (confirm("Delete this savings goal?")) {
      window.FinanceStore.deleteSavingsGoal(id);
      showToast('Savings goal deleted.', 'info');
      renderPage(activeTab);
    }
  }

  // Debt CRUD Actions
  function editDebt(id) {
    openModal('debtModal', id);
  }
  function deleteDebt(id) {
    if (confirm("Delete this debt record?")) {
      window.FinanceStore.deleteDebt(id);
      showToast('Debt record deleted.', 'info');
      renderPage(activeTab);
    }
  }

  // Backup & Import Controller
  function exportDataJSON() {
    const data = JSON.stringify(window.FinanceStore.getState(), null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `vortex_finance_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    showToast('Backup JSON downloaded.', 'success');
  }

  function exportExpensesCSV() {
    const data = window.FinanceStore.getState();
    let csv = 'Category,Description,Date,Amount\n';
    
    data.expenses.forEach(e => {
      const desc = e.description.replace(/"/g, '""');
      csv += `"${e.category}","${desc}","${e.date}",${e.amount}\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `vortex_expenses_report_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    showToast('Expenses CSV exported.', 'success');
  }

  function importDataJSON(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(evt) {
      const success = window.FinanceStore.importData(evt.target.result);
      if (success) {
        showToast('Backup restored successfully!', 'success');
        renderPage(activeTab);
      } else {
        showToast('Invalid backup file structure.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // Reset file input
  }

  function resetToMockData() {
    if (confirm("Reset application to default mock demo data? Current logs will be overwritten.")) {
      window.FinanceStore.resetToDefaults();
      showToast('Database reset to defaults.', 'success');
      renderPage(activeTab);
    }
  }

  function clearAllData() {
    if (confirm("Permanently delete ALL financial logs? This cannot be undone.")) {
      window.FinanceStore.clearAll();
      showToast('All transaction logs cleared.', 'info');
      renderPage(activeTab);
    }
  }

  function changePIN() {
    if (window.PinLock) {
      // Re-show the overlay in 'setup' mode to create a new PIN
      const overlay = document.getElementById('pinOverlay');
      if (overlay) {
        overlay.style.display = 'flex';
        requestAnimationFrame(() => overlay.classList.add('visible'));
      }
      // Remove existing pin so setup mode triggers
      window.FinanceStore.removePin();
      window.PinLock.init();
      showToast('Enter your new PIN to update it.', 'info');
    }
  }

  function removePin() {
    if (confirm("Remove the PIN lock? Anyone with access to your browser can open the app.")) {
      window.FinanceStore.removePin();
      showToast('PIN lock removed. App is now unlocked.', 'info');
    }
  }

  // App Initialization
  function init() {
    initRouter();
    
    // Render initial page
    renderPage(activeTab);
  }

  // Kickstart App once document is fully loaded
  window.addEventListener('DOMContentLoaded', init);

  return {
    init,
    openModal,
    closeModal,
    handleIncomeSubmit,
    handleExpenseSubmit,
    handleSavingsSubmit,
    handleDebtSubmit,
    handleBudgetSubmit,
    handleBudgetCategoryChange,
    filterExpenses,
    editIncome,
    deleteIncome,
    editExpense,
    deleteExpense,
    editSavings,
    deleteSavings,
    editDebt,
    deleteDebt,
    calculateDebtPayoff,
    saveSettings,
    exportDataJSON,
    exportExpensesCSV,
    importDataJSON,
    resetToMockData,
    clearAllData,
    changePIN,
    removePin
  };
})();
