// Data structure
let activities = [];
let balance = 0;
let checkHistory = {}; // { activityId: ['2024-01-05', '2024-01-04', ...] }
let expenses = {}; // { '2024-01-05': [{id, item, amount, timestamp}, ...] }
let lastRewardDate = {}; // { activityId: '2024-01-05' } - tracks when last reward was given (resets streak)

// Track current date for detecting day changes
let currentDate = null; // Will be set after DOM loads
let dateOverride = null; // User can manually set this date

// Initialize app
document.addEventListener('DOMContentLoaded', async function() {
    // Ensure we start with system time (no override)
    dateOverride = null;
    
    await loadData();
    currentDate = getActualSystemDate(); // Use actual system date on load
    updateUI();
    displayCurrentDate();
    
    // Set date inputs to actual system date
    const actualToday = getActualSystemDate();
    const dateInput = document.getElementById('dateOverrideInput');
    if (dateInput) {
        dateInput.value = actualToday;
    }
    
    const historyDateInput = document.getElementById('historyExpenseDate');
    if (historyDateInput) {
        historyDateInput.value = actualToday;
    }
    
    console.log(`🕐 App using SYSTEM TIME: ${actualToday}`);
    
    // Allow Enter key to save in balance modal
    const balanceInput = document.getElementById('balanceInput');
    if (balanceInput) {
        balanceInput.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                saveBalance();
            }
        });
    }
    
    // Auto-save every 5 seconds to prevent data loss
    setInterval(async function() {
        await saveData();
    }, 5000);
    
    // Check for day change every minute (always checks system time)
    setInterval(function() {
        checkForDayChange();
    }, 60000); // Check every 60 seconds
    
    // Save data before page unload
    window.addEventListener('beforeunload', async function() {
        await saveData();
    });
    
    // Save data when page becomes hidden
    document.addEventListener('visibilitychange', async function() {
        if (document.hidden) {
            await saveData();
        }
    });
    
    console.log('✅ App initialized. Data will be saved automatically to IndexedDB and localStorage.');
    console.log('✅ Day change detection enabled - UI will auto-refresh at midnight.');
    console.log('📅 Date override available - set a custom date to view/interact with past or future dates.');
});

// Load data from IndexedDB first, then localStorage
async function loadData() {
    try {
        // Try IndexedDB first (more persistent)
        if ('indexedDB' in window) {
            const data = await loadFromIndexedDB();
            if (data) {
                activities = data.activities || [];
                balance = data.balance || 0;
                checkHistory = data.checkHistory || {};
                expenses = data.expenses || {};
                lastRewardDate = data.lastRewardDate || {};
                console.log('✅ Data loaded from IndexedDB', {
                    activitiesCount: activities.length,
                    balance: balance,
                    lastRewardDateCount: Object.keys(lastRewardDate).length
                });
                return;
            }
        }
    } catch (e) {
        console.log('IndexedDB load failed, trying localStorage:', e);
    }
    
    // Fallback to localStorage
    const savedActivities = localStorage.getItem('activities');
    const savedBalance = localStorage.getItem('balance');
    const savedCheckHistory = localStorage.getItem('checkHistory');
    const savedExpenses = localStorage.getItem('expenses');
    const savedLastRewardDate = localStorage.getItem('lastRewardDate');

    if (savedActivities) activities = JSON.parse(savedActivities);
    if (savedBalance) balance = parseFloat(savedBalance);
    if (savedCheckHistory) checkHistory = JSON.parse(savedCheckHistory);
    if (savedExpenses) expenses = JSON.parse(savedExpenses);
    if (savedLastRewardDate) {
        lastRewardDate = JSON.parse(savedLastRewardDate);
    } else {
        lastRewardDate = {}; // Initialize if not present
    }
    
    if (savedActivities || savedBalance || savedCheckHistory || savedExpenses) {
        console.log('✅ Data loaded from localStorage', {
            activitiesCount: activities.length,
            balance: balance,
            lastRewardDateCount: Object.keys(lastRewardDate).length
        });
        // Migrate to IndexedDB
        await saveData();
    }
}

// Load data from IndexedDB
function loadFromIndexedDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('AllowanceTrackerDB', 1);
        
        request.onerror = () => {
            reject(new Error('IndexedDB not available'));
        };
        
        request.onsuccess = (event) => {
            const db = event.target.result;
            const transaction = db.transaction(['data'], 'readonly');
            const store = transaction.objectStore('data');
            const getRequest = store.get('appData');
            
            getRequest.onsuccess = () => {
                resolve(getRequest.result || null);
            };
            
            getRequest.onerror = () => {
                reject(new Error('Error reading from IndexedDB'));
            };
        };
        
        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains('data')) {
                db.createObjectStore('data');
            }
        };
    });
}

// Save data to IndexedDB and localStorage
async function saveData() {
    const data = {
        activities: activities,
        balance: balance,
        checkHistory: checkHistory,
        expenses: expenses,
        lastRewardDate: lastRewardDate,
        lastSaveTime: new Date().toISOString()
    };
    
    // Save to IndexedDB (more persistent)
    try {
        if ('indexedDB' in window) {
            await saveToIndexedDB(data);
        }
    } catch (e) {
        console.warn('Failed to save to IndexedDB:', e);
    }
    
    // Also save to localStorage (faster access, backup)
    try {
        localStorage.setItem('activities', JSON.stringify(activities));
        localStorage.setItem('balance', balance.toString());
        localStorage.setItem('checkHistory', JSON.stringify(checkHistory));
        localStorage.setItem('expenses', JSON.stringify(expenses));
        localStorage.setItem('lastRewardDate', JSON.stringify(lastRewardDate));
    } catch (e) {
        console.warn('Failed to save to localStorage:', e);
    }
}

// Save data to IndexedDB
function saveToIndexedDB(data) {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('AllowanceTrackerDB', 1);
        
        request.onerror = () => {
            reject(new Error('IndexedDB not available'));
        };
        
        request.onsuccess = (event) => {
            const db = event.target.result;
            const transaction = db.transaction(['data'], 'readwrite');
            const store = transaction.objectStore('data');
            store.put(data, 'appData');
            resolve();
        };
        
        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains('data')) {
                db.createObjectStore('data');
            }
        };
    });
}

// Get today's date string (or overridden date)
// Convert a Date object to YYYY-MM-DD string in LOCAL timezone
function formatDateToLocal(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0'); // Months are 0-indexed
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// Get actual system date in LOCAL timezone (ignores any override)
function getActualSystemDate() {
    return formatDateToLocal(new Date());
}

// Get today's date string (uses override if set, otherwise system date)
function getTodayString() {
    // If user has set a custom date, use that
    if (dateOverride) {
        return dateOverride;
    }
    // Otherwise use system date
    return getActualSystemDate();
}

// Display current date
function displayCurrentDate() {
    const dateStr = getTodayString(); // Gets override date if set
    const dateObj = new Date(dateStr + 'T12:00:00'); // Add time to avoid timezone issues
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    let displayText = dateObj.toLocaleDateString('en-US', options);
    
    // Show indicator if date is overridden vs system time
    if (dateOverride) {
        displayText += ' 📅 (Custom Date)';
    } else {
        displayText += ' 🕐'; // Clock emoji indicates system time
    }
    
    document.getElementById('currentDate').textContent = displayText;
}

// Set date override
function setDateOverride() {
    const dateInput = document.getElementById('dateOverrideInput');
    const selectedDate = dateInput.value;
    
    if (!selectedDate) {
        alert('Please select a date first');
        return;
    }
    
    dateOverride = selectedDate;
    currentDate = selectedDate;
    
    console.log(`📅 Date override set to: ${dateOverride}`);
    
    // Update UI to reflect the new date
    displayCurrentDate();
    updateUI();
    
    console.log('✅ UI updated for custom date. You can now interact with this date.');
}

// Reset to actual today's date
function resetToToday() {
    dateOverride = null;
    const actualToday = getActualSystemDate();
    currentDate = actualToday;
    
    // Update date input to show today
    const dateInput = document.getElementById('dateOverrideInput');
    if (dateInput) {
        dateInput.value = actualToday;
    }
    
    console.log(`📅 Date reset to actual today: ${actualToday}`);
    
    // Update UI to reflect the current date
    displayCurrentDate();
    updateUI();
    
    console.log('✅ UI updated for actual current date.');
}

// Check if a new day has started
function checkForDayChange() {
    // Always use actual system date for day change detection
    const actualSystemDate = getActualSystemDate();
    
    // Track the last known system date (separate from any override)
    if (!window._lastSystemDate) {
        window._lastSystemDate = actualSystemDate;
    }
    
    if (actualSystemDate !== window._lastSystemDate) {
        console.log(`🌅 New day detected! ${window._lastSystemDate} → ${actualSystemDate}`);
        console.log('♻️ Refreshing UI to show new day\'s checklist...');
        
        // Update tracked system date
        window._lastSystemDate = actualSystemDate;
        
        // If no override is active, also update currentDate
        if (!dateOverride) {
            currentDate = actualSystemDate;
            
            // Update date inputs to show actual today
            const dateInput = document.getElementById('dateOverrideInput');
            if (dateInput) {
                dateInput.value = actualSystemDate;
            }
            const historyDateInput = document.getElementById('historyExpenseDate');
            if (historyDateInput) {
                historyDateInput.value = actualSystemDate;
            }
        }
        
        // Refresh the entire UI (NO DATA IS DELETED - only the view changes)
        displayCurrentDate();
        updateUI();
        
        // Log what happens on day change
        const totalExpenseDates = Object.keys(expenses).length;
        const totalExpenseItems = Object.values(expenses).reduce((sum, arr) => sum + arr.length, 0);
        
        console.log('✅ UI refreshed for new day:');
        console.log('   - Daily Check-in: Activities unchecked, expenses show empty for new day');
        console.log('   - Expense History: ALL PRESERVED ✓');
        console.log(`   - Total expense records: ${totalExpenseItems} items across ${totalExpenseDates} dates`);
        console.log('   - Balance: Unchanged');
        if (dateOverride) {
            console.log(`   - Note: Date override still active (${dateOverride})`);
        }
    }
}

// Switch tabs
function switchTab(tabName) {
    // Remove active class from all tabs and buttons
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    document.querySelectorAll('.tab-button').forEach(button => {
        button.classList.remove('active');
    });

    // Add active class to selected tab and button
    document.getElementById(`${tabName}-tab`).classList.add('active');
    event.target.classList.add('active');

    // Update UI
    updateUI();
}

// Add new activity
async function addActivity() {
    const nameInput = document.getElementById('activityName');
    const valueInput = document.getElementById('activityValue');
    const daysInput = document.getElementById('activityDays');

    const name = nameInput.value.trim();
    const value = parseFloat(valueInput.value);
    const daysInRow = parseInt(daysInput.value) || 1;

    if (!name) {
        alert('Please enter an activity name');
        return;
    }

    if (isNaN(value) || value <= 0) {
        alert('Please enter a valid allowance amount');
        return;
    }

    if (daysInRow < 1) {
        alert('Days in row must be at least 1');
        return;
    }

    const newActivity = {
        id: Date.now().toString(),
        name: name,
        value: value,
        daysInRow: daysInRow
    };

    activities.push(newActivity);
    await saveData();
    updateUI();

    // Clear inputs
    nameInput.value = '';
    valueInput.value = '';
    daysInput.value = '1';
}

// Delete activity
async function deleteActivity(id) {
    if (confirm('Are you sure you want to delete this activity?')) {
        activities = activities.filter(activity => activity.id !== id);
        delete checkHistory[id];
        delete lastRewardDate[id];
        await saveData();
        updateUI();
    }
}

// Get consecutive days count for an activity
// Resets after streak completion (only counts days after the last reward date)
function getConsecutiveDays(activityId) {
    const history = checkHistory[activityId] || [];
    if (history.length === 0) return 0;

    const activity = activities.find(a => a.id === activityId);
    if (!activity) return 0;

    // Get the last reward date (if any)
    const lastReward = lastRewardDate[activityId];
    const today = getTodayString(); // This respects dateOverride
    
    // Filter out dates that are on or before the last reward date
    // (These belong to the previous cycle that already earned a reward)
    let relevantDates = history;
    if (lastReward) {
        relevantDates = history.filter(date => date > lastReward);
    }
    
    if (relevantDates.length === 0) return 0;
    
    // Sort dates in descending order (most recent first)
    const sortedDates = relevantDates.sort((a, b) => new Date(b) - new Date(a));
    
    let consecutiveDays = 0;
    
    // Count consecutive days from "today" backwards (uses override date if set)
    const baseDate = new Date(today + 'T12:00:00'); // Use the override-aware date
    for (let i = 0; i < sortedDates.length; i++) {
        const expectedDate = new Date(baseDate);
        expectedDate.setDate(baseDate.getDate() - i);
        const expectedDateStr = formatDateToLocal(expectedDate); // Use local timezone
        
        if (sortedDates[i] === expectedDateStr) {
            consecutiveDays++;
        } else {
            break;
        }
    }
    
    return consecutiveDays;
}

// Check if activity is checked today
function isCheckedToday(activityId) {
    const history = checkHistory[activityId] || [];
    const today = getTodayString();
    return history.includes(today);
}

// Toggle activity check
async function toggleActivity(id) {
    const activity = activities.find(a => a.id === id);
    if (!activity) return;

    const today = getTodayString(); // This respects dateOverride
    const history = checkHistory[id] || [];
    const isChecked = history.includes(today);

    if (isChecked) {
        // Uncheck: check if reward was earned today
        const rewardEarnedToday = lastRewardDate[id] === today;
        
        // Remove today from history
        checkHistory[id] = history.filter(date => date !== today);
        
        // If reward was earned today, subtract the money and remove reward date
        if (rewardEarnedToday) {
            balance -= activity.value;
            delete lastRewardDate[id];
        }
    } else {
        // Check: add today to history
        if (!checkHistory[id]) {
            checkHistory[id] = [];
        }
        checkHistory[id].push(today);
        
        // Calculate consecutive days manually to check if streak is complete
        const lastReward = lastRewardDate[id];
        let relevantDates = checkHistory[id];
        if (lastReward) {
            // Only count days after the last reward date
            relevantDates = checkHistory[id].filter(date => date > lastReward);
        }
        
        // Sort dates in descending order (most recent first)
        const sortedDates = relevantDates.sort((a, b) => new Date(b) - new Date(a));
        
        let consecutiveDays = 0;
        // Count consecutive days from "today" backwards (uses override date if set)
        const baseDate = new Date(today + 'T12:00:00'); // Use the override-aware date
        for (let i = 0; i < sortedDates.length; i++) {
            const expectedDate = new Date(baseDate);
            expectedDate.setDate(baseDate.getDate() - i);
            const expectedDateStr = formatDateToLocal(expectedDate); // Use local timezone
            
            if (sortedDates[i] === expectedDateStr) {
                consecutiveDays++;
            } else {
                break;
            }
        }
        
        // Check if streak is now complete
        if (consecutiveDays === activity.daysInRow) {
            balance += activity.value;
            // Mark today as the last reward date to reset the streak
            lastRewardDate[id] = today;
        }
    }

    await saveData();
    updateUI();
}

// Calculate today's earnings
function calculateTodayEarnings() {
    let earnings = 0;
    const today = getTodayString(); // This respects dateOverride
    
    // Check all activities to see if they earned a reward today
    for (const activity of activities) {
        const id = activity.id;
        const history = checkHistory[id] || [];
        
        // Check if activity was checked today
        if (history.includes(today)) {
            // First check: if lastRewardDate shows reward was earned today
            if (lastRewardDate[id] === today) {
                earnings += activity.value;
            } else {
                // Fallback: recalculate if streak was completed today
                // This handles cases where lastRewardDate might not be set yet
                const lastReward = lastRewardDate[id];
                let relevantDates = history;
                if (lastReward) {
                    // Only count days after the last reward date
                    relevantDates = history.filter(date => date > lastReward);
                }
                
                // Sort dates in descending order (most recent first)
                const sortedDates = relevantDates.sort((a, b) => new Date(b) - new Date(a));
                
                let consecutiveDays = 0;
                // Count consecutive days from "today" backwards (uses override date if set)
                const baseDate = new Date(today + 'T12:00:00'); // Use the override-aware date
                for (let i = 0; i < sortedDates.length; i++) {
                    const expectedDate = new Date(baseDate);
                    expectedDate.setDate(baseDate.getDate() - i);
                    const expectedDateStr = formatDateToLocal(expectedDate); // Use local timezone
                    
                    if (sortedDates[i] === expectedDateStr) {
                        consecutiveDays++;
                    } else {
                        break;
                    }
                }
                
                // If streak is complete and no previous reward date exists (or was before today),
                // then reward was earned today
                if (consecutiveDays === activity.daysInRow) {
                    // Check if this completion happened today (not a previous day)
                    // If lastReward doesn't exist or is before today, and streak is complete, it was earned today
                    if (!lastReward || lastReward < today) {
                        earnings += activity.value;
                    }
                }
            }
        }
    }
    
    return earnings;
}

// Calculate today's expenses
function calculateTodayExpenses() {
    const today = getTodayString();
    const todayExpenses = expenses[today] || [];
    const total = todayExpenses.reduce((total, expense) => total + expense.amount, 0);
    console.log(`📊 calculateTodayExpenses for ${today}: ${todayExpenses.length} item(s), total: $${total.toFixed(2)}`);
    return total;
}

// Add expense
async function addExpense() {
    const itemInput = document.getElementById('expenseItem');
    const amountInput = document.getElementById('expenseAmount');

    const item = itemInput.value.trim();
    const amount = parseFloat(amountInput.value);

    if (!item) {
        alert('Please enter what you spent on');
        return;
    }

    if (isNaN(amount) || amount <= 0) {
        alert('Please enter a valid amount');
        return;
    }

    const today = getTodayString();
    
    console.log(`💳 Adding expense for date: ${today}`);
    
    // Initialize today's expenses if needed
    if (!expenses[today]) {
        expenses[today] = [];
    }

    // Create expense object
    const expense = {
        id: Date.now().toString(),
        item: item,
        amount: amount,
        timestamp: new Date().toISOString()
    };

    expenses[today].push(expense);
    balance -= amount;

    console.log(`💳 Expense added: ${item} - $${amount.toFixed(2)}`);
    console.log(`💰 New balance: $${balance.toFixed(2)}`);
    console.log(`📊 Total expenses for ${today}: ${expenses[today].length} item(s)`);

    await saveData();
    updateUI();

    // Clear inputs
    itemInput.value = '';
    amountInput.value = '';
}

// Delete expense
function deleteExpense(expenseId) {
    const today = getTodayString();
    const todayExpenses = expenses[today] || [];
    
    const expense = todayExpenses.find(e => e.id === expenseId);
    if (!expense) return;

    if (confirm(`Delete expense: ${expense.item}?`)) {
        // Remove expense from list
        expenses[today] = todayExpenses.filter(e => e.id !== expenseId);
        
        // Refund the amount to balance
        balance += expense.amount;
        
        // Clean up empty date entries
        if (expenses[today].length === 0) {
            delete expenses[today];
        }
        
        saveData();
        updateUI();
    }
}

// Update UI
function updateUI() {
    updateBalance();
    renderActivitiesList();
    renderDailyChecklist();
    renderExpensesList();
    renderExpenseHistory();
}

// Update balance display
function updateBalance() {
    document.getElementById('totalBalance').textContent = `$${balance.toFixed(2)}`;
}

// Edit balance
function editBalance() {
    const modal = document.getElementById('balanceModal');
    const input = document.getElementById('balanceInput');
    input.value = balance.toFixed(2);
    modal.classList.add('active');
    input.focus();
    input.select();
}

// Close balance modal
function closeBalanceModal() {
    const modal = document.getElementById('balanceModal');
    modal.classList.remove('active');
}

// Close modal when clicking on overlay
function closeModalOnOverlay(event) {
    if (event.target.id === 'balanceModal') {
        closeBalanceModal();
    }
}

// Save balance
async function saveBalance() {
    const input = document.getElementById('balanceInput');
    const newBalance = parseFloat(input.value);
    
    if (isNaN(newBalance)) {
        alert('Please enter a valid number');
        return;
    }
    
    balance = newBalance;
    await saveData();
    updateBalance();
    closeBalanceModal();
}

// Render expenses list for DAILY PAGE ONLY (shows only today's expenses)
// Note: This does NOT delete past expenses - they are preserved in the expenses object
// and visible in the Expense History tab
function renderExpensesList() {
    const listElement = document.getElementById('expensesList');
    const today = getTodayString();
    const todayExpenses = expenses[today] || []; // Only get TODAY's expenses for display

    console.log(`🖼️ renderExpensesList for ${today}: ${todayExpenses.length} item(s)`);
    if (todayExpenses.length > 0) {
        console.log('📋 Expenses:', todayExpenses);
    }

    if (todayExpenses.length === 0) {
        listElement.innerHTML = '<p class="empty-state">No expenses recorded today.</p>';
        return;
    }

    listElement.innerHTML = todayExpenses.map(expense => `
        <div class="expense-item">
            <div class="expense-info">
                <span class="expense-name">${expense.item}</span>
            </div>
            <span class="expense-amount">-$${expense.amount.toFixed(2)}</span>
            <button class="btn-delete-expense" onclick="deleteExpense('${expense.id}')">Delete</button>
        </div>
    `).join('');
}

// Render expense history - shows ALL expenses from ALL dates (NEVER cleared)
// This data persists indefinitely in IndexedDB and localStorage
function renderExpenseHistory() {
    const listElement = document.getElementById('expenseHistoryList');
    const allTimeTotal = document.getElementById('allTimeExpenses');
    
    // Get ALL dates with expenses, sorted by date (most recent first)
    const dates = Object.keys(expenses).sort((a, b) => new Date(b) - new Date(a));
    
    if (dates.length === 0) {
        listElement.innerHTML = '<p class="empty-state">No expense history yet. Start recording expenses!</p>';
        allTimeTotal.textContent = '$0.00';
        return;
    }
    
    // Calculate all-time total
    let grandTotal = 0;
    for (const date of dates) {
        const dateExpenses = expenses[date] || [];
        grandTotal += dateExpenses.reduce((sum, exp) => sum + exp.amount, 0);
    }
    allTimeTotal.textContent = `$${grandTotal.toFixed(2)}`;
    
    // Build HTML for each date group
    let html = '';
    
    for (const date of dates) {
        const dateExpenses = expenses[date] || [];
        if (dateExpenses.length === 0) continue;
        
        // Calculate daily total
        const dailyTotal = dateExpenses.reduce((sum, exp) => sum + exp.amount, 0);
        
        // Format date for display
        const dateObj = new Date(date + 'T12:00:00');
        const formattedDate = dateObj.toLocaleDateString('en-US', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
        
        // Check if this is today
        const today = getTodayString();
        const isToday = date === today;
        const dateLabel = isToday ? `${formattedDate} (Today)` : formattedDate;
        
        html += `
            <div class="history-date-group">
                <div class="history-date-header">
                    <span class="history-date-title">${dateLabel}</span>
                    <span class="history-date-total">-$${dailyTotal.toFixed(2)}</span>
                </div>
                <div class="history-date-items">
                    ${dateExpenses.map(expense => `
                        <div class="history-expense-item">
                            <div class="history-expense-info">
                                <span class="history-expense-name">${expense.item}</span>
                            </div>
                            <span class="history-expense-amount">-$${expense.amount.toFixed(2)}</span>
                            <div class="history-expense-actions">
                                <button class="btn-archive-history" onclick="archiveHistoryExpense('${date}', '${expense.id}')" title="Remove without refund">Archive</button>
                                <button class="btn-delete-history" onclick="deleteHistoryExpense('${date}', '${expense.id}')" title="Remove and refund">Delete</button>
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }
    
    listElement.innerHTML = html;
}

// Delete expense from history (any date) - REFUNDS the money
async function deleteHistoryExpense(date, expenseId) {
    const dateExpenses = expenses[date] || [];
    const expense = dateExpenses.find(e => e.id === expenseId);
    
    if (!expense) return;
    
    if (confirm(`Delete expense: ${expense.item} (-$${expense.amount.toFixed(2)}) from ${date}?\n\n💰 This will REFUND $${expense.amount.toFixed(2)} to your balance.`)) {
        // Remove expense from list
        expenses[date] = dateExpenses.filter(e => e.id !== expenseId);
        
        // Refund the amount to balance
        balance += expense.amount;
        
        // Clean up empty date entries
        if (expenses[date].length === 0) {
            delete expenses[date];
        }
        
        console.log(`🗑️ Deleted expense "${expense.item}" from ${date}, refunded $${expense.amount.toFixed(2)}`);
        
        await saveData();
        updateUI();
    }
}

// Archive expense from history (any date) - does NOT refund the money
async function archiveHistoryExpense(date, expenseId) {
    const dateExpenses = expenses[date] || [];
    const expense = dateExpenses.find(e => e.id === expenseId);
    
    if (!expense) return;
    
    if (confirm(`Archive expense: ${expense.item} (-$${expense.amount.toFixed(2)}) from ${date}?\n\n📁 This will remove the item but keep the money deducted from your balance.`)) {
        // Remove expense from list (but do NOT refund)
        expenses[date] = dateExpenses.filter(e => e.id !== expenseId);
        
        // Clean up empty date entries
        if (expenses[date].length === 0) {
            delete expenses[date];
        }
        
        console.log(`📁 Archived expense "${expense.item}" from ${date}, balance unchanged`);
        
        await saveData();
        updateUI();
    }
}

// Add expense to history (for any date)
async function addHistoryExpense() {
    const dateInput = document.getElementById('historyExpenseDate');
    const itemInput = document.getElementById('historyExpenseItem');
    const amountInput = document.getElementById('historyExpenseAmount');
    
    const date = dateInput.value;
    const item = itemInput.value.trim();
    const amount = parseFloat(amountInput.value);
    
    if (!date) {
        alert('Please select a date');
        return;
    }
    
    if (!item) {
        alert('Please enter what you spent on');
        return;
    }
    
    if (isNaN(amount) || amount <= 0) {
        alert('Please enter a valid amount');
        return;
    }
    
    // Initialize date's expenses if needed
    if (!expenses[date]) {
        expenses[date] = [];
    }
    
    // Create expense object
    const expense = {
        id: Date.now().toString(),
        item: item,
        amount: amount,
        timestamp: new Date().toISOString()
    };
    
    expenses[date].push(expense);
    balance -= amount;
    
    console.log(`💳 Added expense to history: ${item} - $${amount.toFixed(2)} on ${date}`);
    console.log(`💰 New balance: $${balance.toFixed(2)}`);
    
    await saveData();
    updateUI();
    
    // Clear inputs (but keep the date)
    itemInput.value = '';
    amountInput.value = '';
}

// Render activities list (Manage Activities tab)
function renderActivitiesList() {
    const listElement = document.getElementById('activitiesList');

    if (activities.length === 0) {
        listElement.innerHTML = '<p class="empty-state">No activities yet. Add one above!</p>';
        return;
    }

    listElement.innerHTML = activities.map(activity => `
        <div class="activity-item">
            <div class="activity-info">
                <span class="activity-name">${activity.name}</span>
                <div>
                    <span class="activity-value">$${activity.value.toFixed(2)}</span>
                    <span class="activity-days">${activity.daysInRow === 1 ? 'Daily' : activity.daysInRow + ' days in row'}</span>
                </div>
            </div>
            <button class="btn-delete" onclick="deleteActivity('${activity.id}')">Delete</button>
        </div>
    `).join('');
}

// Render daily checklist
function renderDailyChecklist() {
    const checklistElement = document.getElementById('dailyChecklist');
    const todayEarnings = calculateTodayEarnings();
    const todayExpenses = calculateTodayExpenses();

    // Update stats
    document.getElementById('todayEarnings').textContent = `$${todayEarnings.toFixed(2)}`;
    document.getElementById('todayExpenses').textContent = `$${todayExpenses.toFixed(2)}`;

    if (activities.length === 0) {
        checklistElement.innerHTML = '<p class="empty-state">No activities added yet. Go to "Manage Activities" to add some!</p>';
        return;
    }

    checklistElement.innerHTML = activities.map(activity => {
        const isChecked = isCheckedToday(activity.id);
        const consecutiveDays = getConsecutiveDays(activity.id);
        const checkedClass = isChecked ? 'completed' : '';
        
        // Determine streak status
        let streakHTML = '';
        if (activity.daysInRow > 1) {
            const currentStreak = isChecked ? consecutiveDays : (consecutiveDays > 0 ? consecutiveDays : 0);
            const isComplete = currentStreak >= activity.daysInRow;
            const progressClass = isComplete ? 'streak-complete' : '';
            
            streakHTML = `
                <div class="streak-info">
                    <span class="streak-progress ${progressClass}">${currentStreak}/${activity.daysInRow}</span>
                    <span class="streak-text">${isComplete ? '✓ Reward earned!' : 'Keep going!'}</span>
                </div>
            `;
        }

        return `
            <div class="checklist-item ${checkedClass}">
                <div style="flex: 1;">
                    <div class="checklist-left">
                        <input 
                            type="checkbox" 
                            class="checkbox-custom" 
                            ${isChecked ? 'checked' : ''}
                            onchange="toggleActivity('${activity.id}')"
                        />
                        <span class="activity-name">${activity.name}</span>
                    </div>
                    ${streakHTML}
                </div>
                <span class="activity-value">+$${activity.value.toFixed(2)}</span>
            </div>
        `;
    }).join('');
}
