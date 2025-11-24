import React, { useEffect, useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  Button,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Modal,
} from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';

export default function ExpenseScreen() {
  const db = useSQLiteContext();

  const [expenses, setExpenses] = useState([]);

  // Add form state
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [note, setNote] = useState('');

  // Filter state: 'all' | 'week' | 'month'
  const [filter, setFilter] = useState('all');

  // Edit modal state
  const [editingExpense, setEditingExpense] = useState(null);
  const [editAmount, setEditAmount] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editDate, setEditDate] = useState(''); // YYYY-MM-DD

  // ---------- DB HELPERS ----------

  const loadExpenses = async () => {
    const rows = await db.getAllAsync(
      'SELECT * FROM expenses ORDER BY id DESC;'
    );
    setExpenses(rows);
  };

  const addExpense = async () => {
    const amountNumber = parseFloat(amount);
    if (isNaN(amountNumber) || amountNumber <= 0) return;

    const trimmedCategory = category.trim();
    const trimmedNote = note.trim();
    if (!trimmedCategory) return;

    const today = new Date().toISOString().split('T')[0]; // "YYYY-MM-DD"

    await db.runAsync(
      'INSERT INTO expenses (amount, category, note, date) VALUES (?, ?, ?, ?);',
      [amountNumber, trimmedCategory, trimmedNote || null, today]
    );

    setAmount('');
    setCategory('');
    setNote('');
    await loadExpenses();
  };

  const deleteExpense = async (id) => {
    await db.runAsync('DELETE FROM expenses WHERE id = ?;', [id]);
    await loadExpenses();
  };

  const saveEdit = async () => {
    if (!editingExpense) return;

    const amountNumber = parseFloat(editAmount);
    if (isNaN(amountNumber) || amountNumber <= 0) return;

    const trimmedCategory = editCategory.trim();
    const trimmedNote = editNote.trim();
    const trimmedDate = editDate.trim();

    if (!trimmedCategory || !trimmedDate) return;

    await db.runAsync(
      `
      UPDATE expenses
      SET amount = ?, category = ?, note = ?, date = ?
      WHERE id = ?;
    `,
      [amountNumber, trimmedCategory, trimmedNote || null, trimmedDate, editingExpense.id]
    );

    closeEditModal();
    await loadExpenses();
  };

  const openEditModal = (expense) => {
    setEditingExpense(expense);
    setEditAmount(String(expense.amount));
    setEditCategory(expense.category);
    setEditNote(expense.note || '');
    setEditDate(expense.date || new Date().toISOString().split('T')[0]);
  };

  const closeEditModal = () => {
    setEditingExpense(null);
    setEditAmount('');
    setEditCategory('');
    setEditNote('');
    setEditDate('');
  };

  // ---------- DATE / FILTER HELPERS ----------

  const isSameDayOrAfter = (dateStr, compareDate) => {
    const d = new Date(dateStr);
    // Zero out times to avoid timezone weirdness
    const c = new Date(compareDate);
    d.setHours(0, 0, 0, 0);
    c.setHours(0, 0, 0, 0);
    return d.getTime() >= c.getTime();
  };

  const isDateInCurrentWeek = (dateStr) => {
    const today = new Date();
    const dayOfWeek = today.getDay(); // 0 (Sun) - 6 (Sat)
    const diffToMonday = (dayOfWeek + 6) % 7; // convert so Monday is start
    const monday = new Date(today);
    monday.setDate(today.getDate() - diffToMonday);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);

    const d = new Date(dateStr);
    d.setHours(0, 0, 0, 0);
    monday.setHours(0, 0, 0, 0);
    sunday.setHours(0, 0, 0, 0);

    return d.getTime() >= monday.getTime() && d.getTime() <= sunday.getTime();
  };

  const isDateInCurrentMonth = (dateStr) => {
    const today = new Date();
    const d = new Date(dateStr);
    return (
      d.getFullYear() === today.getFullYear() &&
      d.getMonth() === today.getMonth()
    );
  };

  const getFilteredExpenses = () => {
    if (filter === 'all') return expenses;

    if (filter === 'week') {
      return expenses.filter((e) => e.date && isDateInCurrentWeek(e.date));
    }

    if (filter === 'month') {
      return expenses.filter((e) => e.date && isDateInCurrentMonth(e.date));
    }

    return expenses;
  };

  const filteredExpenses = getFilteredExpenses();

  // ---------- ANALYTICS (TOTALS) ----------

  const totalSpending = filteredExpenses.reduce(
    (sum, exp) => sum + Number(exp.amount || 0),
    0
  );

  const categoryTotals = filteredExpenses.reduce((acc, exp) => {
    const key = exp.category || 'Other';
    const prev = acc[key] || 0;
    acc[key] = prev + Number(exp.amount || 0);
    return acc;
  }, {});

  const filterLabel = {
    all: 'All Time',
    week: 'This Week',
    month: 'This Month',
  }[filter];

  // ---------- UI RENDER ----------

  const renderExpense = ({ item }) => (
    <View style={styles.expenseRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.expenseAmount}>
          ${Number(item.amount).toFixed(2)}
        </Text>
        <Text style={styles.expenseCategory}>{item.category}</Text>
        {item.note ? <Text style={styles.expenseNote}>{item.note}</Text> : null}
        {item.date ? (
          <Text style={styles.expenseDate}>{item.date}</Text>
        ) : null}
      </View>

      <View style={styles.rowActions}>
        <TouchableOpacity
          style={styles.editButton}
          onPress={() => openEditModal(item)}
        >
          <Text style={styles.editText}>Edit</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => deleteExpense(item.id)}>
          <Text style={styles.delete}>✕</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  useEffect(() => {
    async function setup() {
      // IMPORTANT: If you had an older DB without `date`,
      // uninstall the app / clear data so this schema is used fresh.
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS expenses (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          amount REAL NOT NULL,
          category TEXT NOT NULL,
          note TEXT,
          date TEXT NOT NULL
        );
      `);

      await loadExpenses();
    }

    setup();
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.heading}>Student Expense Tracker</Text>

      {/* --- ADD FORM --- */}
      <View style={styles.form}>
        <TextInput
          style={styles.input}
          placeholder="Amount (e.g. 12.50)"
          placeholderTextColor="#9ca3af"
          keyboardType="numeric"
          value={amount}
          onChangeText={setAmount}
        />
        <TextInput
          style={styles.input}
          placeholder="Category (Food, Books, Rent...)"
          placeholderTextColor="#9ca3af"
          value={category}
          onChangeText={setCategory}
        />
        <TextInput
          style={styles.input}
          placeholder="Note (optional)"
          placeholderTextColor="#9ca3af"
          value={note}
          onChangeText={setNote}
        />
        <Button title="Add Expense" onPress={addExpense} />
      </View>

      {/* --- FILTER BUTTONS --- */}
      <View style={styles.filterRow}>
        <FilterButton
          label="All"
          active={filter === 'all'}
          onPress={() => setFilter('all')}
        />
        <FilterButton
          label="This Week"
          active={filter === 'week'}
          onPress={() => setFilter('week')}
        />
        <FilterButton
          label="This Month"
          active={filter === 'month'}
          onPress={() => setFilter('month')}
        />
      </View>

      {/* --- TOTALS SUMMARY --- */}
      <View style={styles.summaryCard}>
        <Text style={styles.summaryTitle}>
          Total Spending ({filterLabel}):
        </Text>
        <Text style={styles.summaryAmount}>
          ${totalSpending.toFixed(2)}
        </Text>
      </View>

      {/* --- CATEGORY BREAKDOWN --- */}
      <View style={styles.categoryCard}>
        <Text style={styles.categoryTitle}>
          By Category ({filterLabel})
        </Text>
        {Object.keys(categoryTotals).length === 0 ? (
          <Text style={styles.categoryEmpty}>
            No expenses for this filter.
          </Text>
        ) : (
          Object.entries(categoryTotals).map(([cat, total]) => (
            <View key={cat} style={styles.categoryRow}>
              <Text style={styles.categoryName}>{cat}</Text>
              <Text style={styles.categoryValue}>
                ${total.toFixed(2)}
              </Text>
            </View>
          ))
        )}
      </View>

      {/* --- EXPENSE LIST --- */}
      <FlatList
        data={filteredExpenses}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderExpense}
        ListEmptyComponent={
          <Text style={styles.empty}>No expenses yet.</Text>
        }
        style={{ marginTop: 8 }}
      />

      <Text style={styles.footer}>
        Expenses are stored locally with SQLite. Filters and totals update based
        on the visible list.
      </Text>

      {/* --- EDIT MODAL --- */}
      <Modal
        visible={!!editingExpense}
        transparent
        animationType="slide"
        onRequestClose={closeEditModal}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Edit Expense</Text>

            <TextInput
              style={styles.input}
              placeholder="Amount"
              placeholderTextColor="#9ca3af"
              keyboardType="numeric"
              value={editAmount}
              onChangeText={setEditAmount}
            />
            <TextInput
              style={styles.input}
              placeholder="Category"
              placeholderTextColor="#9ca3af"
              value={editCategory}
              onChangeText={setEditCategory}
            />
            <TextInput
              style={styles.input}
              placeholder="Note (optional)"
              placeholderTextColor="#9ca3af"
              value={editNote}
              onChangeText={setEditNote}
            />
            <TextInput
              style={styles.input}
              placeholder="Date (YYYY-MM-DD)"
              placeholderTextColor="#9ca3af"
              value={editDate}
              onChangeText={setEditDate}
            />

            <View style={styles.modalButtons}>
              <Button title="Save" onPress={saveEdit} />
              <View style={{ height: 8 }} />
              <Button title="Cancel" color="#9ca3af" onPress={closeEditModal} />
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// Small presentational component for filter buttons
function FilterButton({ label, active, onPress }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[
        styles.filterButton,
        active && styles.filterButtonActive,
      ]}
    >
      <Text
        style={[
          styles.filterText,
          active && styles.filterTextActive,
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#111827' },
  heading: {
    fontSize: 24,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 16,
  },
  form: {
    marginBottom: 16,
    gap: 8,
  },
  input: {
    padding: 10,
    backgroundColor: '#1f2937',
    color: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#374151',
  },
  filterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 8,
  },
  filterButton: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#4b5563',
    alignItems: 'center',
  },
  filterButtonActive: {
    backgroundColor: '#fbbf24',
    borderColor: '#fbbf24',
  },
  filterText: {
    color: '#e5e7eb',
    fontSize: 12,
    fontWeight: '500',
  },
  filterTextActive: {
    color: '#111827',
  },
  summaryCard: {
    backgroundColor: '#1f2937',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  summaryTitle: {
    color: '#9ca3af',
    fontSize: 12,
  },
  summaryAmount: {
    color: '#fbbf24',
    fontSize: 20,
    fontWeight: '700',
    marginTop: 4,
  },
  categoryCard: {
    backgroundColor: '#111827',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#374151',
    marginBottom: 8,
  },
  categoryTitle: {
    color: '#e5e7eb',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 6,
  },
  categoryEmpty: {
    color: '#6b7280',
    fontSize: 12,
  },
  categoryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  categoryName: {
    color: '#d1d5db',
    fontSize: 13,
  },
  categoryValue: {
    color: '#f9fafb',
    fontSize: 13,
    fontWeight: '600',
  },
  expenseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1f2937',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  expenseAmount: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fbbf24',
  },
  expenseCategory: {
    fontSize: 14,
    color: '#e5e7eb',
  },
  expenseNote: {
    fontSize: 12,
    color: '#9ca3af',
  },
  expenseDate: {
    fontSize: 11,
    color: '#6b7280',
    marginTop: 2,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 12,
    gap: 8,
  },
  editButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#4b5563',
  },
  editText: {
    color: '#e5e7eb',
    fontSize: 12,
  },
  delete: {
    color: '#f87171',
    fontSize: 20,
  },
  empty: {
    color: '#9ca3af',
    marginTop: 24,
    textAlign: 'center',
  },
  footer: {
    textAlign: 'center',
    color: '#6b7280',
    marginTop: 12,
    fontSize: 12,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.85)',
    justifyContent: 'center',
    padding: 16,
  },
  modalContent: {
    backgroundColor: '#111827',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#374151',
  },
  modalTitle: {
    color: '#f9fafb',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 12,
  },
  modalButtons: {
    marginTop: 12,
  },
});
