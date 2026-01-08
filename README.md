# Daily Activity Allowance Tracker

A simple web application to track daily activities and accumulate allowances.

## Features

- **Two Main Views:**
  - **Daily Check-in**: Check off activities completed today and see your earnings
  - **Manage Activities**: Add, view, and delete activities with their monetary values

- **Key Functionality:**
  - Add activities with custom allowance amounts
  - **Streak-based rewards**: Set "days in row" requirement (1-N days)
    - Activities with 1 day = immediate reward
    - Activities with 2+ days = must complete consecutively to earn reward
  - Check off completed activities daily
  - Track streak progress for each activity
  - **Expense tracking**: Record what you spend your balance on
    - Add multiple expense items per day
    - Each expense reduces your balance
    - Delete expenses to refund the amount
  - Track total accumulated balance
  - View today's earnings and expenses
  - Manually edit balance for corrections
  - Data persists in browser's localStorage

## How to Use

1. Open `index.html` in your web browser
2. Start by going to the "Manage Activities" tab
3. Add activities with their respective allowance values and streak requirements:
   - "Exercise - $5 - 1 day" (immediate reward)
   - "Meditation - $10 - 7 days" (reward after 7 consecutive days)
4. Switch to "Daily Check-in" tab
5. Check off activities as you complete them each day
6. Record expenses when you spend your allowance:
   - Enter what you bought and the amount
   - Click "Add Expense" to deduct from balance
   - Delete expenses if you made a mistake (refunds the amount)
7. Watch your streak progress and balance grow!

### Streak System

- Activities with **1 day in row**: Earn money immediately when checked
- Activities with **2+ days in row**: Must complete consecutively to earn reward
  - Example: 4 days in row means you must check in for 4 consecutive days
  - On the 4th consecutive day, you'll earn the allowance
  - Miss a day? Streak resets and you start over
  - Visual progress indicator shows current streak (e.g., "2/4 days")

## Technical Details

- Pure HTML, CSS, and JavaScript (no frameworks required)
- Uses localStorage for data persistence
- Responsive design works on desktop and mobile
- Automatically resets daily checklist at midnight

## Files

- `index.html` - Main application structure
- `styles.css` - All styling and design
- `app.js` - Application logic and data management
- `README.md` - This file

## Browser Compatibility

Works on all modern browsers (Chrome, Firefox, Safari, Edge) that support:
- localStorage
- ES6 JavaScript
- CSS Grid and Flexbox

