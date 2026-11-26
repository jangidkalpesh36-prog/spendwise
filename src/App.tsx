import React, { useState, useEffect, useMemo } from 'react';
import {
  Wallet,
  Receipt,
  PieChart as PieChartIcon,
  MessageSquareText,
  Sparkles,
  ArrowUpRight,
  ArrowDownLeft,
  Plus,
  Trash2,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Users,
  Send,
  HelpCircle,
  FileText,
  Sliders,
  TrendingDown,
  ShieldAlert,
  ChevronRight,
  Info,
  DollarSign,
  Smartphone,
  Shield,
  MessageSquare,
  Mail
} from 'lucide-react';
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';
import confetti from 'canvas-confetti';
import { googleSignIn, initAuth, logout, getAccessToken } from './services/auth';

// Types
interface Transaction {
  id: string;
  date: string;
  merchant: string;
  amount: number;
  type: 'debit' | 'credit';
  category: string;
  method: 'UPI' | 'Card' | 'Bank Transfer';
  confidence: number;
  rawMessage?: string;
  reference?: string;
}

interface BudgetsState {
  monthlyIncome: number;
  limits: Record<string, number>;
}

interface FeedbackItem {
  id: string;
  name: string;
  email: string;
  rating: number;
  comment: string;
  date: string;
}

const OWNER_EMAIL = 'kpjangid2006@gmail.com';

const STANDARD_CATEGORIES = [
  'Food',
  'Transport',
  'Shopping',
  'Bills',
  'Entertainment',
  'Education',
  'Health',
  'Other'
];

const STUDENT_CATEGORIES = [
  ...STANDARD_CATEGORIES,
  'Canteen',
  'Books',
  'Stationery',
  'Hostel/Rent'
];

const SAMPLE_SMS_MESSAGES = [
  "Rs 85.00 debited from A/c XX4521 on 02-Nov-26 to VPA canteen@upi (Campus Canteen). UPI Ref 631204551201.",
  "Rs 1,499.00 spent on HDFC Credit Card ending 9012 at Zomato on 03-Nov-26. Auth code 882140.",
  "Dear UPI user, A/c XX4521 is credited by Rs 15,000.00 on 05-Nov-26 by VPA parent@okaxis (Pocket Money). Ref 5389102341.",
  "Rs 450.00 debited via UPI to VPA uber@paytm (Uber India) on 06-Nov-26. UPI Ref 782104859102.",
  "Rs 2,999.00 debited from A/c XX4521 on 08-Nov-26 for Amazon India Shopping. UPI Ref 910234851203.",
  "Rs 750.00 debited for electricity bill payment via GPay on 10-Nov-26. UPI Ref 334910258102."
];

const INITIAL_TRANSACTIONS: Transaction[] = [
  { id: '1', date: '2026-11-01', merchant: 'Monthly Stipend / Salary', amount: 25000, type: 'credit', category: 'Other', method: 'Bank Transfer', confidence: 1 },
  { id: '2', date: '2026-11-02', merchant: 'Campus Canteen', amount: 85, type: 'debit', category: 'Canteen', method: 'UPI', confidence: 0.98, rawMessage: SAMPLE_SMS_MESSAGES[0] },
  { id: '3', date: '2026-11-03', merchant: 'Zomato', amount: 1499, type: 'debit', category: 'Food', method: 'Card', confidence: 0.99, rawMessage: SAMPLE_SMS_MESSAGES[1] },
  { id: '4', date: '2026-11-05', merchant: 'Pocket Money', amount: 15000, type: 'credit', category: 'Other', method: 'UPI', confidence: 0.99, rawMessage: SAMPLE_SMS_MESSAGES[2] },
  { id: '5', date: '2026-11-06', merchant: 'Uber India', amount: 450, type: 'debit', category: 'Transport', method: 'UPI', confidence: 0.97, rawMessage: SAMPLE_SMS_MESSAGES[3] }
];

const STANDARD_BUDGET_PRESET: BudgetsState = {
  monthlyIncome: 35000,
  limits: {
    Food: 8000,
    Transport: 3000,
    Shopping: 5000,
    Bills: 4000,
    Entertainment: 3000,
    Education: 2000,
    Health: 1500,
    Other: 2500,
    Canteen: 2000,
    Books: 1500,
    Stationery: 500,
    'Hostel/Rent': 10000
  }
};

const STUDENT_BUDGET_PRESET: BudgetsState = {
  monthlyIncome: 12000,
  limits: {
    Food: 3000,
    Transport: 1000,
    Shopping: 1500,
    Bills: 1000,
    Entertainment: 1000,
    Education: 1000,
    Health: 500,
    Other: 1000,
    Canteen: 2500,
    Books: 1000,
    Stationery: 500,
    'Hostel/Rent': 4000
  }
};

const CHART_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16', '#F97316', '#6366F1'];

const PRACTICAL_TIPS: Record<string, string> = {
  Food: "Try meal prepping or reducing dining out and delivery app orders for the remainder of the month.",
  Canteen: "Pack snacks or water from home to cut down frequent canteen runs.",
  Transport: "Opt for local public transit, metro, or shared autos instead of cab aggregators.",
  Shopping: "Institute a strict 48-hour cooling-off rule before purchasing non-essential items.",
  Bills: "Audit recurring subscriptions and switch off unused appliances to reduce utility bills.",
  Entertainment: "Switch to free community events, outdoor walks, or home movie nights.",
  Education: "Borrow reference textbooks from the college library or study with digital notes.",
  Books: "Explore second-hand bookstores or digital e-library editions.",
  Stationery: "Use remaining notebook pages and buy only essential stationery items.",
  Health: "Ask your physician for generic drug alternatives and prioritize preventive wellness.",
  'Hostel/Rent': "Optimize monthly shared expenses and utilities with roommates.",
  Other: "Review miscellaneous discretionary outlays and prioritize essential savings."
};

function getPracticalTip(category: string): string {
  return PRACTICAL_TIPS[category] || "Review your discretionary expenses in this category and pause non-essential purchases.";
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'overview' | 'import' | 'budgets' | 'ledger' | 'chat' | 'admin'>('overview');
  const [isStudentMode, setIsStudentMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('spendwise_student_mode');
    return saved !== null ? JSON.parse(saved) : true;
  });

  // Auth & User Email state
  const [userEmail, setUserEmail] = useState<string | null>(() => {
    return localStorage.getItem('spendwise_user_email');
  });
  const [userName, setUserName] = useState<string | null>(() => {
    return localStorage.getItem('spendwise_user_name');
  });
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Transient email address for budget alerts (not stored permanently in DB, only in React state)
  const [alertEmail, setAlertEmail] = useState<string>(() => userEmail || '');

  // Backup modal and draft ready state
  const [modalEmailData, setModalEmailData] = useState<{ subject: string; body: string; recipient: string } | null>(null);
  const [draftReadyCategory, setDraftReadyCategory] = useState<string | null>(null);
  const [copiedSuccess, setCopiedSuccess] = useState(false);

  useEffect(() => {
    if (userEmail && !alertEmail) {
      setAlertEmail(userEmail);
    }
  }, [userEmail]);

  const isOwner = userEmail?.toLowerCase() === OWNER_EMAIL.toLowerCase();

  // Scoped data keys based on userEmail
  const storageKeyTxns = userEmail ? `spendwise_transactions_${userEmail}` : 'spendwise_transactions_guest';
  const storageKeyBudgets = userEmail ? `spendwise_budgets_${userEmail}` : 'spendwise_budgets_guest';

  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    const saved = localStorage.getItem(storageKeyTxns);
    return saved ? JSON.parse(saved) : INITIAL_TRANSACTIONS;
  });

  const [budgets, setBudgets] = useState<BudgetsState>(() => {
    const saved = localStorage.getItem(storageKeyBudgets);
    return saved ? JSON.parse(saved) : STUDENT_BUDGET_PRESET;
  });

  // Reload scoped data when userEmail changes
  useEffect(() => {
    const txnsSaved = localStorage.getItem(storageKeyTxns);
    setTransactions(txnsSaved ? JSON.parse(txnsSaved) : INITIAL_TRANSACTIONS);

    const budgetsSaved = localStorage.getItem(storageKeyBudgets);
    setBudgets(budgetsSaved ? JSON.parse(budgetsSaved) : STUDENT_BUDGET_PRESET);

    if (userEmail) {
      const registry: Array<{ email: string; name: string; lastLogin: string }> = JSON.parse(localStorage.getItem('spendwise_users_registry') || '[]');
      const currentName = userName || userEmail.split('@')[0];
      if (!registry.some(u => u.email.toLowerCase() === userEmail.toLowerCase())) {
        registry.push({ email: userEmail, name: currentName, lastLogin: new Date().toISOString() });
      } else {
        const entry = registry.find(u => u.email.toLowerCase() === userEmail.toLowerCase());
        if (entry) {
          entry.lastLogin = new Date().toISOString();
          if (currentName) entry.name = currentName;
        }
      }
      localStorage.setItem('spendwise_users_registry', JSON.stringify(registry));
    }
  }, [userEmail]);

  useEffect(() => {
    localStorage.setItem(storageKeyTxns, JSON.stringify(transactions));
  }, [transactions, storageKeyTxns]);

  useEffect(() => {
    localStorage.setItem(storageKeyBudgets, JSON.stringify(budgets));
  }, [budgets, storageKeyBudgets]);

  // Feedback state
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackStatus, setFeedbackStatus] = useState<string | null>(null);

  const handleSendFeedback = (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackComment.trim() || !userEmail) return;
    const currentName = userName || userEmail.split('@')[0];
    const feedbackList: FeedbackItem[] = JSON.parse(localStorage.getItem('spendwise_feedback') || '[]');
    feedbackList.unshift({
      id: 'fb_' + Date.now(),
      name: currentName,
      email: userEmail,
      rating: feedbackRating,
      comment: feedbackComment.trim(),
      date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    });
    localStorage.setItem('spendwise_feedback', JSON.stringify(feedbackList));
    setFeedbackComment('');
    setFeedbackRating(5);
    setFeedbackStatus('Feedback submitted successfully!');
    setTimeout(() => setFeedbackStatus(null), 4000);
  };

  const allFeedback: FeedbackItem[] = useMemo(() => {
    return JSON.parse(localStorage.getItem('spendwise_feedback') || '[]');
  }, [activeTab]);

  const allRegisteredUsers = useMemo(() => {
    const registry: Array<{ email: string; name: string; lastLogin: string }> = JSON.parse(localStorage.getItem('spendwise_users_registry') || '[]');
    if (userEmail && !registry.some(u => u.email.toLowerCase() === userEmail.toLowerCase())) {
      registry.push({ email: userEmail, name: userName || userEmail.split('@')[0], lastLogin: new Date().toISOString() });
    }
    return registry.map(u => {
      const uTxns: Transaction[] = JSON.parse(localStorage.getItem(`spendwise_transactions_${u.email}`) || '[]');
      const spent = uTxns.filter(t => t.type === 'debit').reduce((sum, t) => sum + t.amount, 0);
      return {
        name: u.name || u.email.split('@')[0],
        email: u.email,
        lastLogin: u.lastLogin,
        transactionCount: uTxns.length,
        totalSpent: spent
      };
    });
  }, [userEmail, transactions]);

  // Auth state listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (user, token) => {
        if (user.email) {
          setUserEmail(user.email);
          localStorage.setItem('spendwise_user_email', user.email);
          if (!alertEmail) setAlertEmail(user.email);
        }
        if (user.displayName) {
          setUserName(user.displayName);
          localStorage.setItem('spendwise_user_name', user.displayName);
        }
        setAccessToken(token);
      },
      () => {
        setAccessToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    try {
      const res = await googleSignIn();
      if (res.user.email) {
        setUserEmail(res.user.email);
        localStorage.setItem('spendwise_user_email', res.user.email);
        setAlertEmail(res.user.email);
      }
      if (res.user.displayName) {
        setUserName(res.user.displayName);
        localStorage.setItem('spendwise_user_name', res.user.displayName);
      }
      setAccessToken(res.accessToken);
    } catch (err: any) {
      alert(`Google sign-in failed: ${err.message}`);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUserEmail(null);
    setUserName(null);
    setAccessToken(null);
    localStorage.removeItem('spendwise_user_email');
    localStorage.removeItem('spendwise_user_name');
    setActiveTab('overview');
  };

  // SMS Import State
  const [smsInput, setSmsInput] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);

  // Manual Entry State
  const [manualDate, setManualDate] = useState(new Date().toISOString().split('T')[0]);
  const [manualMerchant, setManualMerchant] = useState('');
  const [manualAmount, setManualAmount] = useState('');
  const [manualType, setManualType] = useState<'debit' | 'credit'>('debit');
  const [manualCategory, setManualCategory] = useState('Food');
  const [manualMethod, setManualMethod] = useState<'UPI' | 'Card' | 'Bank Transfer'>('UPI');

  // Insights State
  const [insightsData, setInsightsData] = useState<{ analysis: string; tips: string[] } | null>(null);
  const [isLoadingInsights, setIsLoadingInsights] = useState(false);

  // Chat State
  const [chatMessages, setChatMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([
    { role: 'assistant', text: "Namaste! I'm your SpendWise AI assistant. Ask me anything about your monthly spending, UPI transfers, or budget goals in English, Hindi, or Hinglish!" }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [isChatting, setIsChatting] = useState(false);

  // Split with Friends State
  const [splitAmount, setSplitAmount] = useState('');
  const [splitFriendsCount, setSplitFriendsCount] = useState('2');
  const [splitDescription, setSplitDescription] = useState('Canteen bill / Snacks');
  const [splitResult, setSplitResult] = useState<string | null>(null);

  useEffect(() => {
    localStorage.setItem('spendwise_student_mode', JSON.stringify(isStudentMode));
  }, [isStudentMode]);

  const toggleStudentMode = () => {
    const nextMode = !isStudentMode;
    setIsStudentMode(nextMode);
    setBudgets(nextMode ? STUDENT_BUDGET_PRESET : STANDARD_BUDGET_PRESET);
  };

  const activeCategories = isStudentMode ? STUDENT_CATEGORIES : STANDARD_CATEGORIES;

  // Financial calculations
  const totalIncome = useMemo(() => {
    return transactions.filter(t => t.type === 'credit').reduce((sum, t) => sum + t.amount, 0) || budgets.monthlyIncome;
  }, [transactions, budgets.monthlyIncome]);

  const totalSpent = useMemo(() => {
    return transactions.filter(t => t.type === 'debit').reduce((sum, t) => sum + t.amount, 0);
  }, [transactions]);

  const remainingBalance = totalIncome - totalSpent;

  // Category spending breakdown
  const categorySpending = useMemo(() => {
    const map: Record<string, number> = {};
    activeCategories.forEach(cat => { map[cat] = 0; });
    transactions.filter(t => t.type === 'debit').forEach(t => {
      const cat = activeCategories.includes(t.category) ? t.category : 'Other';
      map[cat] = (map[cat] || 0) + t.amount;
    });
    return Object.entries(map)
      .filter(([_, amount]) => amount > 0)
      .map(([name, value]) => ({ name, value }));
  }, [transactions, activeCategories]);

  // Weekly bar chart calculation (Week 1 to Week 4)
  const weeklySpending = useMemo(() => {
    const weeks = [
      { name: 'Week 1', spent: 0 },
      { name: 'Week 2', spent: 0 },
      { name: 'Week 3', spent: 0 },
      { name: 'Week 4', spent: 0 }
    ];
    transactions.filter(t => t.type === 'debit').forEach(t => {
      const day = new Date(t.date).getDate();
      if (day <= 7) weeks[0].spent += t.amount;
      else if (day <= 14) weeks[1].spent += t.amount;
      else if (day <= 21) weeks[2].spent += t.amount;
      else weeks[3].spent += t.amount;
    });
    return weeks;
  }, [transactions]);

  // Budget overspending / projection alerts (>= 100% or projected overspent)
  const overspentAlerts = useMemo(() => {
    const alerts: Array<{ category: string; spent: number; limit: number; percentage: number; overAmount: number; paceNote: string }> = [];
    const currentDay = new Date().getDate();
    const daysInMonth = 30;
    const progressRatio = Math.max(1, currentDay) / daysInMonth;

    Object.entries(budgets.limits).forEach(([cat, limit]) => {
      if (!activeCategories.includes(cat)) return;
      const spent = transactions.filter(t => t.type === 'debit' && t.category === cat).reduce((s, t) => s + t.amount, 0);
      if (limit <= 0) return;
      const percentage = (spent / limit) * 100;
      const projectedTotal = spent / progressRatio;

      if (percentage >= 100 || projectedTotal > limit) {
        const overAmount = Math.max(0, spent - limit);
        const overspendDay = projectedTotal > limit ? Math.min(30, Math.round(limit / (spent / currentDay))) : 30;
        const paceNote = percentage >= 100 
          ? `Budget exceeded by ₹${overAmount.toLocaleString('en-IN')}` 
          : `Projected to overspend by day ${overspendDay}`;

        alerts.push({
          category: cat,
          spent,
          limit,
          percentage: Math.round(percentage),
          overAmount,
          paceNote
        });
      }
    });
    return alerts;
  }, [transactions, budgets.limits, activeCategories]);

  // General budget alerts (>= 80%) for overview
  const budgetAlerts = useMemo(() => {
    const alerts: Array<{ category: string; spent: number; limit: number; percentage: number; status: 'amber' | 'red'; paceNote: string }> = [];
    const currentDay = new Date().getDate();
    const daysInMonth = 30;
    const progressRatio = Math.max(1, currentDay) / daysInMonth;

    Object.entries(budgets.limits).forEach(([cat, limit]) => {
      if (!activeCategories.includes(cat)) return;
      const spent = transactions.filter(t => t.type === 'debit' && t.category === cat).reduce((s, t) => s + t.amount, 0);
      if (limit <= 0) return;
      const percentage = (spent / limit) * 100;

      if (percentage >= 80) {
        const projectedTotal = spent / progressRatio;
        const overspendDay = projectedTotal > limit ? Math.min(30, Math.round(limit / (spent / currentDay))) : 30;
        const paceNote = projectedTotal > limit 
          ? `At this pace you will overspend ${cat} by day ${overspendDay}` 
          : `On track, but nearing limit!`;

        alerts.push({
          category: cat,
          spent,
          limit,
          percentage: Math.round(percentage),
          status: percentage >= 100 ? 'red' : 'amber',
          paceNote
        });
      }
    });
    return alerts;
  }, [transactions, budgets.limits, activeCategories]);

  // Handle "Email me this alert" click
  const handleEmailAlertClick = (alert: { category: string; spent: number; limit: number; percentage: number; overAmount: number; paceNote: string }) => {
    const recipient = alertEmail.trim() || userEmail || 'your-email@gmail.com';
    const subject = `SpendWise Alert: ${alert.category} budget exceeded`;
    const practicalTip = getPracticalTip(alert.category);
    const body = `Hello,\n\nYour budget for category "${alert.category}" has reached or is projected to exceed the limit.\n\n` +
      `- Category: ${alert.category}\n` +
      `- Budget Limit: ₹${alert.limit.toLocaleString('en-IN')}\n` +
      `- Amount Spent: ₹${alert.spent.toLocaleString('en-IN')}\n` +
      `- Over / Projected Over Budget: ₹${alert.overAmount.toLocaleString('en-IN')} (${alert.percentage}%)\n\n` +
      `Practical Tip to Stop Spending:\n${practicalTip}\n\n` +
      `Best regards,\nSpendWise Assistant`;

    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(recipient)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

    try {
      const newWin = window.open(gmailUrl, '_blank');
      if (!newWin || newWin.closed || typeof newWin.closed === 'undefined') {
        setModalEmailData({ subject, body, recipient });
      }
    } catch (e) {
      setModalEmailData({ subject, body, recipient });
    }

    setDraftReadyCategory(alert.category);
    setTimeout(() => {
      setDraftReadyCategory(null);
    }, 4000);
  };

  // Handle SMS Import API call with duplicate filtering
  const handleImportSMS = async () => {
    if (!smsInput.trim()) return;
    setIsImporting(true);
    setImportStatus('Parsing SMS messages with Gemini AI...');

    try {
      const response = await fetch('/api/gemini/parse-sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: smsInput })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Server error during SMS import');
      }

      if (data.transactions && Array.isArray(data.transactions) && data.transactions.length > 0) {
        let duplicatesCount = 0;
        const newTxns: Transaction[] = [];

        data.transactions.forEach((t: any, index: number) => {
          const incomingRef = (t.reference || '').trim().toLowerCase();
          const incomingMerchant = (t.merchant || '').trim().toLowerCase();
          const incomingDate = t.date;
          const incomingAmount = Number(t.amount) || 0;
          const incomingType = t.type === 'credit' ? 'credit' : 'debit';

          const isDuplicate = transactions.some(existing => {
            const existingRef = (existing.reference || '').trim().toLowerCase();
            const existingMerchant = (existing.merchant || '').trim().toLowerCase();
            
            if (incomingRef && existingRef && incomingRef === existingRef) {
              return true;
            }

            if (
              existing.date === incomingDate &&
              existingMerchant === incomingMerchant &&
              existing.amount === incomingAmount &&
              existing.type === incomingType
            ) {
              return true;
            }

            return false;
          });

          if (isDuplicate) {
            duplicatesCount++;
          } else {
            newTxns.push({
              id: 'imported_' + Date.now() + '_' + index,
              date: incomingDate || new Date().toISOString().split('T')[0],
              merchant: t.merchant || 'Unknown Merchant',
              amount: incomingAmount,
              type: incomingType,
              category: activeCategories.includes(t.category) ? t.category : 'Other',
              method: ['UPI', 'Card', 'Bank Transfer'].includes(t.method) ? t.method : 'UPI',
              confidence: Number(t.confidence) || 0.9,
              rawMessage: t.rawMessage || '',
              reference: t.reference || ''
            });
          }
        });

        if (newTxns.length > 0) {
          setTransactions(prev => [...newTxns, ...prev]);
        }

        let statusMsg = `Successfully imported ${newTxns.length} transactions.`;
        if (duplicatesCount > 0) {
          statusMsg += ` ${duplicatesCount} duplicate${duplicatesCount > 1 ? 's' : ''} skipped.`;
        }
        setImportStatus(statusMsg);
        setSmsInput('');
        confetti({ particleCount: 80, spread: 60, origin: { y: 0.6 } });
      } else {
        setImportStatus('No valid transactions could be parsed from the text. Please check the format.');
      }
    } catch (err: any) {
      console.error(err);
      setImportStatus(`Error: ${err.message || 'Failed to connect to AI server'}`);
    } finally {
      setIsImporting(false);
    }
  };

  const handleLoadSampleSMS = () => {
    setSmsInput(SAMPLE_SMS_MESSAGES.join('\n\n'));
    setImportStatus('Loaded 6 realistic sample bank/UPI SMS messages. Click "Parse with AI"!');
  };

  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualMerchant || !manualAmount) return;
    const newTxn: Transaction = {
      id: 'manual_' + Date.now(),
      date: manualDate,
      merchant: manualMerchant,
      amount: Number(manualAmount),
      type: manualType,
      category: manualCategory,
      method: manualMethod,
      confidence: 1.0
    };
    setTransactions(prev => [newTxn, ...prev]);
    setManualMerchant('');
    setManualAmount('');
  };

  const handleDeleteTxn = (id: string) => {
    setTransactions(prev => prev.filter(t => t.id !== id));
  };

  const handleResetPreset = () => {
    setBudgets(isStudentMode ? STUDENT_BUDGET_PRESET : STANDARD_BUDGET_PRESET);
  };

  const handleFetchInsights = async () => {
    setIsLoadingInsights(true);
    try {
      const response = await fetch('/api/gemini/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ledger: transactions, budgets, isStudentMode })
      });
      const data = await response.json();
      if (response.ok && data.success) {
        setInsightsData({ analysis: data.analysis, tips: data.tips });
      } else {
        throw new Error(data.error || 'Failed to fetch insights');
      }
    } catch (err: any) {
      alert(`Could not fetch AI insights: ${err.message}`);
    } finally {
      setIsLoadingInsights(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || isChatting) return;

    const userMsg = chatInput.trim();
    setChatInput('');
    setChatMessages(prev => [...prev, { role: 'user', text: userMsg }]);
    setIsChatting(true);

    try {
      const response = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMsg,
          ledger: transactions,
          budgets,
          isStudentMode
        })
      });
      const data = await response.json();
      if (response.ok && data.success) {
        setChatMessages(prev => [...prev, { role: 'assistant', text: data.reply }]);
      } else {
        throw new Error(data.error || 'Chat error');
      }
    } catch (err: any) {
      setChatMessages(prev => [...prev, { role: 'assistant', text: `Sorry, I encountered an error: ${err.message}. Please try again!` }]);
    } finally {
      setIsChatting(false);
    }
  };

  const handleCalculateSplit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(splitAmount);
    const count = Number(splitFriendsCount) + 1;
    if (!amt || isNaN(amt) || count <= 1) return;
    const perPerson = Math.round((amt / count) * 100) / 100;
    const msg = `Bhai, for ${splitDescription}, total is Rs ${amt}. Your share is Rs ${perPerson}. Please UPI me!`;
    setSplitResult(msg);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-blue-600 selection:text-white pb-16">
      {/* Backup Modal if window.open is blocked */}
      {modalEmailData && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Mail className="w-5 h-5 text-blue-400" /> Gmail Compose Backup
              </h3>
              <button
                onClick={() => { setModalEmailData(null); setCopiedSuccess(false); }}
                className="text-slate-400 hover:text-white text-sm font-semibold"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-400">
              Pop-up was blocked by your browser. Copy the email text below or open Gmail manually.
            </p>

            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-2 text-xs font-mono text-slate-300 max-h-60 overflow-y-auto select-all">
              <div><strong className="text-blue-400">To:</strong> {modalEmailData.recipient}</div>
              <div><strong className="text-blue-400">Subject:</strong> {modalEmailData.subject}</div>
              <div className="whitespace-pre-wrap pt-2 border-t border-slate-800">{modalEmailData.body}</div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() => {
                  const fullText = `To: ${modalEmailData.recipient}\nSubject: ${modalEmailData.subject}\n\n${modalEmailData.body}`;
                  navigator.clipboard.writeText(fullText);
                  setCopiedSuccess(true);
                  setTimeout(() => setCopiedSuccess(false), 3000);
                }}
                className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-xl transition-all shadow-md"
              >
                {copiedSuccess ? 'Copied to Clipboard!' : 'Copy email text'}
              </button>
              <button
                onClick={() => { setModalEmailData(null); setCopiedSuccess(false); }}
                className="px-4 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl transition-all"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-slate-900/80 backdrop-blur-md border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center shadow-lg shadow-blue-500/20">
              <Wallet className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-white">SpendWise</span>
              <span className="hidden sm:inline-block ml-2 text-xs px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 font-medium">
                {isOwner ? '👑 Owner View' : isStudentMode ? 'Student Mode' : 'Pro Mode'}
              </span>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="hidden md:flex items-center gap-1 bg-slate-950/60 p-1 rounded-xl border border-slate-800/80">
            <button
              onClick={() => setActiveTab('overview')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all ${
                activeTab === 'overview'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
              }`}
            >
              Overview
            </button>
            <button
              onClick={() => setActiveTab('import')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all flex items-center gap-1.5 ${
                activeTab === 'import'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" /> Import SMS
            </button>
            <button
              onClick={() => setActiveTab('budgets')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all ${
                activeTab === 'budgets'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
              }`}
            >
              Budgets
            </button>
            <button
              onClick={() => setActiveTab('ledger')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all ${
                activeTab === 'ledger'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
              }`}
            >
              Ledger ({transactions.length})
            </button>
            <button
              onClick={() => setActiveTab('chat')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all flex items-center gap-1.5 ${
                activeTab === 'chat'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
              }`}
            >
              <MessageSquareText className="w-3.5 h-3.5 text-amber-400" /> Budget Chat
            </button>

            {/* Admin Overview Tab for Owner Only */}
            {isOwner && (
              <button
                onClick={() => setActiveTab('admin')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all flex items-center gap-1.5 ${
                  activeTab === 'admin'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-indigo-300 hover:text-white hover:bg-indigo-950/50 border border-indigo-500/30'
                }`}
              >
                <Shield className="w-3.5 h-3.5 text-indigo-400" /> Admin Overview
              </button>
            )}
          </nav>

          {/* Right Action / Auth & Mode Switch */}
          <div className="flex items-center gap-3 shrink-0">
            {userEmail ? (
              <div className="hidden sm:flex items-center gap-2 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800 text-xs text-slate-200">
                <span className={`w-2 h-2 rounded-full ${isOwner ? 'bg-amber-400' : 'bg-emerald-400'}`}></span>
                <span className="truncate max-w-[140px] font-medium">{userName || userEmail}</span>
                <button onClick={handleLogout} className="text-slate-400 hover:text-white ml-1 font-medium transition-colors">Logout</button>
              </div>
            ) : (
              <button
                onClick={handleGoogleLogin}
                disabled={isLoggingIn}
                className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium bg-white text-slate-900 rounded-lg hover:bg-slate-100 transition-all shadow-sm"
              >
                <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-3.5 h-3.5">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                </svg>
                <span>{isLoggingIn ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>
            )}

            <button
              onClick={toggleStudentMode}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-all ${
                isStudentMode
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-300 hover:bg-amber-500/20'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
              }`}
            >
              {isStudentMode ? '🎓 Student Mode' : '💼 Pro Mode'}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Bar */}
        <div className="flex md:hidden items-center justify-around border-t border-slate-800 bg-slate-900 py-2 px-1">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-3 py-1 text-xs font-medium rounded-md ${activeTab === 'overview' ? 'bg-blue-600 text-white' : 'text-slate-400'}`}
          >
            Overview
          </button>
          <button
            onClick={() => setActiveTab('import')}
            className={`px-3 py-1 text-xs font-medium rounded-md ${activeTab === 'import' ? 'bg-blue-600 text-white' : 'text-slate-400'}`}
          >
            SMS
          </button>
          <button
            onClick={() => setActiveTab('budgets')}
            className={`px-3 py-1 text-xs font-medium rounded-md ${activeTab === 'budgets' ? 'bg-blue-600 text-white' : 'text-slate-400'}`}
          >
            Budgets
          </button>
          <button
            onClick={() => setActiveTab('ledger')}
            className={`px-3 py-1 text-xs font-medium rounded-md ${activeTab === 'ledger' ? 'bg-blue-600 text-white' : 'text-slate-400'}`}
          >
            Ledger
          </button>
          <button
            onClick={() => setActiveTab('chat')}
            className={`px-3 py-1 text-xs font-medium rounded-md ${activeTab === 'chat' ? 'bg-blue-600 text-white' : 'text-slate-400'}`}
          >
            Chat
          </button>
          {isOwner && (
            <button
              onClick={() => setActiveTab('admin')}
              className={`px-3 py-1 text-xs font-medium rounded-md ${activeTab === 'admin' ? 'bg-indigo-600 text-white' : 'text-indigo-400'}`}
            >
              Admin
            </button>
          )}
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        
        {/* Red Alert Banners for Overspent / Projected Overspent Categories */}
        {overspentAlerts.map(alert => (
          <div key={alert.category} className="bg-rose-500/15 border border-rose-500/40 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-lg shadow-rose-950/20">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-rose-500/20 text-rose-400 shrink-0 mt-0.5">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-rose-200">Critical Budget Alert: {alert.category}</h4>
                <p className="text-xs text-rose-300/90 mt-0.5">
                  Spent <span className="font-mono font-semibold">₹{alert.spent.toLocaleString('en-IN')}</span> of <span className="font-mono font-semibold">₹{alert.limit.toLocaleString('en-IN')}</span> limit ({alert.percentage}%). {alert.paceNote}.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                onClick={() => handleEmailAlertClick(alert)}
                className="px-4 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-xl transition-all shadow-md flex items-center gap-2 cursor-pointer"
              >
                <Mail className="w-4 h-4" /> Email me this alert
              </button>
              {draftReadyCategory === alert.category && (
                <span className="text-xs font-semibold text-emerald-300 bg-emerald-500/20 border border-emerald-500/40 px-3 py-1.5 rounded-xl animate-fade-in">
                  Email draft ready
                </span>
              )}
            </div>
          </div>
        ))}

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Top KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Total Income</span>
                  <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400"><ArrowDownLeft className="w-4 h-4" /></div>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-2xl font-bold font-mono tracking-tight text-white">₹{totalIncome.toLocaleString('en-IN')}</span>
                </div>
                <p className="mt-1 text-xs text-slate-400">Monthly estimated / actual</p>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Total Spent</span>
                  <div className="p-2 rounded-xl bg-rose-500/10 text-rose-400"><ArrowUpRight className="w-4 h-4" /></div>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-2xl font-bold font-mono tracking-tight text-white">₹{totalSpent.toLocaleString('en-IN')}</span>
                </div>
                <p className="mt-1 text-xs text-slate-400">Across all categories</p>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Remaining Balance</span>
                  <div className="p-2 rounded-xl bg-blue-500/10 text-blue-400"><Wallet className="w-4 h-4" /></div>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className={`text-2xl font-bold font-mono tracking-tight ${remainingBalance < 0 ? 'text-rose-400' : 'text-white'}`}>
                    ₹{remainingBalance.toLocaleString('en-IN')}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">Available funds</p>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-sm relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400 uppercase tracking-wider">Smart Alerts</span>
                  <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400"><ShieldAlert className="w-4 h-4" /></div>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-2xl font-bold font-mono tracking-tight text-white">{budgetAlerts.length}</span>
                </div>
                <p className="mt-1 text-xs text-amber-400/90">{budgetAlerts.length > 0 ? 'Action required' : 'All budgets healthy'}</p>
              </div>
            </div>

            {/* Charts Section */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Doughnut Chart: Category Spending */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 lg:col-span-1 flex flex-col justify-between">
                <div>
                  <h3 className="text-base font-semibold text-white">Spending by Category</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Distribution of debit expenses</p>
                </div>
                <div className="h-64 my-4 flex items-center justify-center">
                  {categorySpending.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={categorySpending}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={90}
                          paddingAngle={4}
                          dataKey="value"
                        >
                          {categorySpending.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.75rem', color: '#fff' }}
                          formatter={(value: any) => [`₹${Number(value).toLocaleString('en-IN')}`, 'Spent']}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <p className="text-xs text-slate-500">No expense records yet</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto">
                  {categorySpending.map((entry, index) => (
                    <div key={entry.name} className="flex items-center gap-1.5 text-xs text-slate-300">
                      <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }} />
                      <span>{entry.name} (₹{entry.value})</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Weekly Bar Chart */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 lg:col-span-2 flex flex-col justify-between">
                <div>
                  <h3 className="text-base font-semibold text-white">Weekly Spending Pace (Month View)</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Aggregated weekly cash outflow</p>
                </div>
                <div className="h-64 my-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weeklySpending}>
                      <XAxis dataKey="name" stroke="#64748b" fontSize={12} />
                      <YAxis stroke="#64748b" fontSize={12} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.75rem', color: '#fff' }}
                        formatter={(value: any) => [`₹${Number(value).toLocaleString('en-IN')}`, 'Spent']}
                      />
                      <Bar dataKey="spent" fill="#3B82F6" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-400 border-t border-slate-800/80 pt-4">
                  <span>Tip: Paste your bank SMS messages to auto-classify your expenses instantly.</span>
                  <button
                    onClick={() => setActiveTab('import')}
                    className="text-blue-400 hover:text-blue-300 font-medium flex items-center gap-1"
                  >
                    Import SMS <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* AI Insights, Split Tool & Customer Feedback Section */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* AI Insights */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-blue-400" />
                    <h3 className="text-base font-semibold text-white">Gemini Financial Insights</h3>
                  </div>
                  <button
                    onClick={handleFetchInsights}
                    disabled={isLoadingInsights}
                    className="px-3.5 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg transition-all flex items-center gap-1.5"
                  >
                    {isLoadingInsights ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    Generate Insights
                  </button>
                </div>

                {insightsData ? (
                  <div className="space-y-4">
                    <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 text-sm text-slate-300 leading-relaxed">
                      {insightsData.analysis}
                    </div>
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-blue-400 uppercase tracking-wider">3 Practical Savings Tips</h4>
                      {insightsData.tips.map((tip, idx) => (
                        <div key={idx} className="flex items-start gap-2.5 text-xs text-slate-300 bg-slate-950/40 p-2.5 rounded-lg border border-slate-800/60">
                          <span className="w-5 h-5 rounded-full bg-blue-500/10 text-blue-400 flex items-center justify-center shrink-0 font-bold">{idx + 1}</span>
                          <p className="mt-0.5">{tip}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-10">
                    <p className="text-xs text-slate-400 mb-3">Click generate to get AI-powered spending analysis and savings tips tailored to your ledger.</p>
                    <button
                      onClick={handleFetchInsights}
                      disabled={isLoadingInsights}
                      className="px-4 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white rounded-xl transition-all"
                    >
                      Analyze My Spending
                    </button>
                  </div>
                )}
              </div>

              {/* Split with Friends & Feedback */}
              <div className="space-y-6">
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
                  <div className="flex items-center gap-2 mb-4">
                    <Users className="w-5 h-5 text-amber-400" />
                    <h3 className="text-base font-semibold text-white">Split with Friends</h3>
                  </div>
                  <form onSubmit={handleCalculateSplit} className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-400 mb-1">Total Bill (₹)</label>
                        <input
                          type="number"
                          value={splitAmount}
                          onChange={e => setSplitAmount(e.target.value)}
                          placeholder="e.g. 600"
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-400 mb-1">Friends Count</label>
                        <input
                          type="number"
                          value={splitFriendsCount}
                          onChange={e => setSplitFriendsCount(e.target.value)}
                          placeholder="e.g. 3"
                          min="1"
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>
                    <div>
                      <input
                        type="text"
                        value={splitDescription}
                        onChange={e => setSplitDescription(e.target.value)}
                        placeholder="Description (e.g. Pizza)"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2 text-xs font-medium bg-amber-600 hover:bg-amber-500 text-white rounded-xl transition-all"
                    >
                      Calculate Split Share
                    </button>
                  </form>
                  {splitResult && (
                    <div className="mt-3 p-3 rounded-xl bg-slate-950 border border-amber-500/30 text-xs text-slate-200 font-mono">
                      {splitResult}
                    </div>
                  )}
                </div>

                {/* Customer Feedback Card */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
                  <div className="flex items-center gap-2 mb-3">
                    <MessageSquare className="w-5 h-5 text-blue-400" />
                    <h3 className="text-base font-semibold text-white">Send Feedback</h3>
                  </div>
                  <p className="text-xs text-slate-400 mb-3">Rate your experience and share comments with the app owner.</p>

                  <form onSubmit={handleSendFeedback} className="space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-400">Rating:</span>
                      <div className="flex gap-1">
                        {[1, 2, 3, 4, 5].map(star => (
                          <button
                            type="button"
                            key={star}
                            onClick={() => setFeedbackRating(star)}
                            className={`text-lg transition-colors ${star <= feedbackRating ? 'text-amber-400' : 'text-slate-700'}`}
                          >
                            ★
                          </button>
                        ))}
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      value={feedbackComment}
                      onChange={e => setFeedbackComment(e.target.value)}
                      placeholder={userEmail ? "Write your comment here..." : "Please sign in with Google to submit feedback."}
                      disabled={!userEmail}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-blue-500 disabled:opacity-50"
                    />

                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-500">{userEmail ? `Posting as ${userName || userEmail}` : 'Sign in required'}</span>
                      <button
                        type="submit"
                        disabled={!userEmail || !feedbackComment.trim()}
                        className="px-4 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl transition-all"
                      >
                        Submit Feedback
                      </button>
                    </div>
                    {feedbackStatus && <p className="text-xs text-emerald-400">{feedbackStatus}</p>}
                  </form>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* IMPORT SMS TAB */}
        {activeTab === 'import' && (
          <div className="max-w-3xl mx-auto space-y-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-bold text-white">Import Bank & UPI SMS</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Paste raw SMS text or CSV rows below. Gemini will parse all transactions in one batch request.</p>
                </div>
                <button
                  onClick={handleLoadSampleSMS}
                  className="px-3.5 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-blue-400 border border-slate-700 rounded-xl transition-all flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Load Sample SMS (6)
                </button>
              </div>

              <div className="space-y-4">
                <textarea
                  rows={8}
                  value={smsInput}
                  onChange={e => setSmsInput(e.target.value)}
                  placeholder="Paste your bank or UPI SMS messages here..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500 font-mono leading-relaxed"
                />

                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Duplicates are automatically skipped.</span>
                  <button
                    onClick={handleImportSMS}
                    disabled={isImporting || !smsInput.trim()}
                    className="px-5 py-2.5 text-sm font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl transition-all shadow-lg shadow-blue-600/25 flex items-center gap-2"
                  >
                    {isImporting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    Parse with Gemini AI
                  </button>
                </div>

                {importStatus && (
                  <div className={`p-3.5 rounded-xl text-xs flex items-center gap-2 ${importStatus.includes('Error') ? 'bg-rose-500/10 text-rose-300 border border-rose-500/30' : 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30'}`}>
                    {importStatus.includes('Error') ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
                    <span>{importStatus}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Quick Manual Entry Form */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
              <h3 className="text-base font-semibold text-white mb-2">Quick Manual Entry</h3>
              <form onSubmit={handleManualAdd} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Date</label>
                  <input
                    type="date"
                    value={manualDate}
                    onChange={e => setManualDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Merchant / Source</label>
                  <input
                    type="text"
                    value={manualMerchant}
                    onChange={e => setManualMerchant(e.target.value)}
                    placeholder="e.g. Chai Stall"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    value={manualAmount}
                    onChange={e => setManualAmount(e.target.value)}
                    placeholder="e.g. 30"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Type</label>
                  <select
                    value={manualType}
                    onChange={e => setManualType(e.target.value as 'debit' | 'credit')}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="debit">Debit (Expense)</option>
                    <option value="credit">Credit (Income)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Category</label>
                  <select
                    value={manualCategory}
                    onChange={e => setManualCategory(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  >
                    {activeCategories.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Method</label>
                  <select
                    value={manualMethod}
                    onChange={e => setManualMethod(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Card">Card</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </div>
                <div className="sm:col-span-3 pt-2">
                  <button
                    type="submit"
                    className="w-full py-2.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl transition-all shadow-md"
                  >
                    Add Transaction to Ledger
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* BUDGETS TAB */}
        {activeTab === 'budgets' && (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-white">Monthly Budgets & Category Limits</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Set monthly income, alert recipient email, and spending caps per category.</p>
                </div>
                <button
                  onClick={handleResetPreset}
                  className="px-3.5 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 rounded-xl transition-all"
                >
                  Reset to {isStudentMode ? 'Student Preset' : 'Standard Preset'}
                </button>
              </div>

              {/* Monthly Income & Alert Email Settings */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="text-sm font-semibold text-white">Monthly Income (₹)</span>
                    <p className="text-xs text-slate-400">Used for savings calculations</p>
                  </div>
                  <input
                    type="number"
                    value={budgets.monthlyIncome}
                    onChange={e => setBudgets({ ...budgets, monthlyIncome: Number(e.target.value) || 0 })}
                    className="w-32 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm font-mono text-white text-right focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-2">
                  <div>
                    <span className="text-sm font-semibold text-white">Alert Email Address</span>
                    <p className="text-xs text-slate-400">Recipient for Gmail compose alerts (not stored permanently)</p>
                  </div>
                  <input
                    type="email"
                    value={alertEmail}
                    onChange={e => setAlertEmail(e.target.value)}
                    placeholder="e.g. your-email@gmail.com"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Category Limits List */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {activeCategories.map(cat => {
                  const spent = transactions.filter(t => t.type === 'debit' && t.category === cat).reduce((sum, t) => sum + t.amount, 0);
                  const limit = budgets.limits[cat] || 0;
                  const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
                  const isRed = pct >= 100;
                  const isAmber = pct >= 80 && !isRed;

                  return (
                    <div key={cat} className="bg-slate-950 border border-slate-800 p-4 rounded-xl space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-white">{cat}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${isRed ? 'bg-rose-500/10 text-rose-400 border border-rose-500/30' : isAmber ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30' : 'bg-emerald-500/10 text-emerald-400'}`}>
                          {pct}% spent {isRed ? '⚠️ Over Budget!' : ''}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>Spent: ₹{spent.toLocaleString('en-IN')}</span>
                        <div className="flex items-center gap-1.5">
                          <span>Limit: ₹</span>
                          <input
                            type="number"
                            value={limit}
                            onChange={e => {
                              const val = Number(e.target.value) || 0;
                              setBudgets(prev => ({
                                ...prev,
                                limits: { ...prev.limits, [cat]: val }
                              }));
                            }}
                            className="w-24 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-white text-right focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>

                      <div className="w-full bg-slate-900 h-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${isRed ? 'bg-rose-500' : isAmber ? 'bg-amber-500' : 'bg-blue-500'}`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* LEDGER TAB */}
        {activeTab === 'ledger' && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-white">Transaction Ledger</h2>
                <p className="text-xs text-slate-400 mt-0.5">All parsed UPI SMS transactions and manual entries</p>
              </div>
              <button
                onClick={() => setActiveTab('import')}
                className="px-3.5 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-xl transition-all flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Import More SMS
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 font-medium">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Merchant / Source</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-right">Amount (₹)</th>
                    <th className="py-3 px-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {transactions.length > 0 ? (
                    transactions.map(t => (
                      <tr key={t.id} className="hover:bg-slate-800/40 transition-colors">
                        <td className="py-3 px-4 font-mono text-slate-300">{t.date}</td>
                        <td className="py-3 px-4 font-medium text-white">{t.merchant}</td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-medium">
                            {t.category}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-400">{t.method}</td>
                        <td className="py-3 px-4">
                          <span className={`font-semibold ${t.type === 'credit' ? 'text-emerald-400' : 'text-slate-300'}`}>
                            {t.type.toUpperCase()}
                          </span>
                        </td>
                        <td className={`py-3 px-4 font-mono text-right font-bold ${t.type === 'credit' ? 'text-emerald-400' : 'text-white'}`}>
                          {t.type === 'credit' ? '+' : '-'}₹{t.amount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            onClick={() => handleDeleteTxn(t.id)}
                            className="p-1 rounded-lg hover:bg-rose-500/10 text-slate-500 hover:text-rose-400 transition-colors"
                            title="Delete transaction"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-500">
                        No transactions recorded yet. Go to Import SMS to paste bank alerts or add manually.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* CHAT TAB */}
        {activeTab === 'chat' && (
          <div className="max-w-3xl mx-auto bg-slate-900 border border-slate-800 rounded-2xl flex flex-col h-[70vh]">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center">
                  <MessageSquareText className="w-5 h-5 text-amber-400" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">SpendWise Budget Chat</h3>
                  <p className="text-xs text-slate-400">Ask in English, Hindi, or Hinglish about your finances</p>
                </div>
              </div>
              <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                AI Active
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {chatMessages.map((msg, idx) => (
                <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] p-3.5 rounded-2xl text-xs sm:text-sm leading-relaxed ${msg.role === 'user' ? 'bg-blue-600 text-white rounded-br-sm' : 'bg-slate-950 border border-slate-800 text-slate-200 rounded-bl-sm'}`}>
                    {msg.text}
                  </div>
                </div>
              ))}
              {isChatting && (
                <div className="flex justify-start">
                  <div className="bg-slate-950 border border-slate-800 p-3.5 rounded-2xl text-xs text-slate-400 flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Thinking...
                  </div>
                </div>
              )}
            </div>

            <form onSubmit={handleSendMessage} className="p-4 border-t border-slate-800 flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                placeholder="e.g. How much did I spend on food this month? / Kharcha kaise control karein?"
                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={isChatting || !chatInput.trim()}
                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl transition-all shadow-md"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}

        {/* ADMIN OVERVIEW TAB (Owner Only) */}
        {activeTab === 'admin' && isOwner && (
          <div className="space-y-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-lg font-bold text-white flex items-center gap-2">
                    <Shield className="w-5 h-5 text-indigo-400" /> Owner Admin Dashboard
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">Overview of total users, activity summaries, and customer feedback.</p>
                </div>
                <span className="text-xs px-3 py-1 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/30 font-semibold">
                  Owner: {OWNER_EMAIL}
                </span>
              </div>

              {/* Total Users KPI */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
                  <span className="text-xs text-slate-400 uppercase tracking-wider font-medium">Total Registered Users</span>
                  <p className="text-2xl font-bold font-mono text-white mt-2">{allRegisteredUsers.length}</p>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
                  <span className="text-xs text-slate-400 uppercase tracking-wider font-medium">Total Feedback Received</span>
                  <p className="text-2xl font-bold font-mono text-indigo-400 mt-2">{allFeedback.length}</p>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
                  <span className="text-xs text-slate-400 uppercase tracking-wider font-medium">Active Status</span>
                  <p className="text-2xl font-bold font-mono text-emerald-400 mt-2">Online</p>
                </div>
              </div>

              {/* Each User's Activity Summary */}
              <div className="space-y-4 mb-8">
                <h3 className="text-sm font-semibold text-white">Users Activity Summary</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400 font-medium">
                        <th className="py-3 px-4">User Name & Gmail</th>
                        <th className="py-3 px-4">Last Active</th>
                        <th className="py-3 px-4">Transactions Logged</th>
                        <th className="py-3 px-4 text-right">Total Spent (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {allRegisteredUsers.length > 0 ? (
                        allRegisteredUsers.map(u => (
                          <tr key={u.email} className="hover:bg-slate-800/30">
                            <td className="py-3 px-4 font-medium text-white flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-emerald-400" />
                              {u.name} <span className="text-slate-500 font-normal">({u.email})</span> {u.email.toLowerCase() === OWNER_EMAIL.toLowerCase() ? '👑' : ''}
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-400">{new Date(u.lastLogin).toLocaleString()}</td>
                            <td className="py-3 px-4 font-mono text-slate-300">{u.transactionCount} items</td>
                            <td className="py-3 px-4 font-mono text-right text-rose-400 font-bold">₹{u.totalSpent.toLocaleString('en-IN')}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-slate-500">No users registered yet.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* All Feedback Received (Simple List) */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-white">All Feedback Received ({allFeedback.length})</h3>
                <div className="space-y-3">
                  {allFeedback.length > 0 ? (
                    allFeedback.map(fb => (
                      <div key={fb.id} className="bg-slate-950 border border-slate-800 p-4 rounded-xl space-y-2">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between text-xs gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-white">{fb.name}</span>
                            <span className="text-slate-500">({fb.email})</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="flex gap-0.5">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <span key={i} className={`text-xs ${i < fb.rating ? 'text-amber-400' : 'text-slate-700'}`}>★</span>
                              ))}
                            </div>
                            <span className="font-mono text-slate-400">{fb.date}</span>
                          </div>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">{fb.comment}</p>
                      </div>
                    ))
                  ) : (
                    <div className="bg-slate-950 border border-slate-800 p-6 rounded-xl text-center text-xs text-slate-500">
                      No feedback submitted yet.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
