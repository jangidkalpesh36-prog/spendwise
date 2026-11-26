import express from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.use(express.json());

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY || '',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  async function callWithRetry<T>(fn: () => Promise<T>, retries = 3, delay = 2500): Promise<T> {
    try {
      return await fn();
    } catch (error: any) {
      const errStr = String(error?.message || error);
      const isBusy = errStr.includes('503') || errStr.includes('429') || errStr.includes('RESOURCE_EXHAUSTED') || errStr.includes('overloaded');
      if (retries > 0 && isBusy) {
        console.warn(`Gemini busy/rate-limited (${errStr}), retrying in ${delay}ms... (${retries} retries left)`);
        await new Promise((res) => setTimeout(res, delay));
        return callWithRetry(fn, retries - 1, delay * 1.5);
      }
      throw error;
    }
  }

  // Parse SMS endpoint
  app.post('/api/gemini/parse-sms', async (req, res) => {
    try {
      const { text } = req.body;
      if (!text || typeof text !== 'string') {
        return res.status(400).json({ error: 'Text input is required' });
      }

      const prompt = `You are a financial SMS parser for India (UPI, bank debits/credits, alerts).
Below is the raw text pasted by the user containing one or multiple bank/UPI SMS messages or transaction records:

${text}

Extract each transaction into a JSON array. 
Rules:
- Messages with "debited", "spent", "paid", "sent", "withdrawal" are "debit".
- Messages with "credited", "received", "added", "cashback" are "credit" (income).
- Format date as YYYY-MM-DD (if year is missing, assume current year 2026).
- Amount must be a clean number (e.g. 85.00 -> 85).
- Category must be one of: "Food", "Transport", "Shopping", "Bills", "Entertainment", "Education", "Health", "Canteen", "Books", "Stationery", "Hostel/Rent", "Other".
- Method must be one of: "UPI", "Card", "Bank Transfer".
- Confidence must be a float between 0 and 1.
- If a specific line or message cannot be parsed as a financial transaction, skip it. Do not fail the whole batch.

Return JSON matching the schema.`;

      let responseText = '';
      const primaryModel = 'gemini-4-hydrogen';
      const fallbackModel = 'gemini-3.1-flash-lite';

      try {
        const resp = await callWithRetry(() =>
          ai.models.generateContent({
            model: primaryModel,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    date: { type: Type.STRING, description: 'YYYY-MM-DD format' },
                    merchant: { type: Type.STRING, description: 'Merchant or sender/receiver name' },
                    amount: { type: Type.NUMBER, description: 'Transaction amount in INR' },
                    type: { type: Type.STRING, description: 'debit or credit' },
                    category: { type: Type.STRING, description: 'Category name' },
                    method: { type: Type.STRING, description: 'UPI, Card, or Bank Transfer' },
                    confidence: { type: Type.NUMBER, description: 'Confidence between 0 and 1' },
                    rawMessage: { type: Type.STRING, description: 'Original text snippet' },
                    reference: { type: Type.STRING, description: 'UPI Ref number or Auth code if present' },
                  },
                },
              },
            },
          })
        );
        responseText = resp.text || '[]';
      } catch (primaryErr: any) {
        console.warn('Primary model failed, attempting fallback model...', primaryErr?.message);
        const respFallback = await callWithRetry(() =>
          ai.models.generateContent({
            model: fallbackModel,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    date: { type: Type.STRING },
                    merchant: { type: Type.STRING },
                    amount: { type: Type.NUMBER },
                    type: { type: Type.STRING },
                    category: { type: Type.STRING },
                    method: { type: Type.STRING },
                    confidence: { type: Type.NUMBER },
                    rawMessage: { type: Type.STRING },
                    reference: { type: Type.STRING },
                  },
                },
              },
            },
          })
        );
        responseText = respFallback.text || '[]';
      }

      let parsedTransactions = [];
      try {
        parsedTransactions = JSON.parse(responseText);
      } catch (parseErr) {
        console.error('JSON parse error from Gemini response:', responseText);
        parsedTransactions = [];
      }

      res.json({ success: true, transactions: parsedTransactions });
    } catch (error: any) {
      console.error('SMS parsing error:', error);
      res.status(500).json({ error: error.message || 'Failed to parse SMS batch' });
    }
  });

  // Insights endpoint
  app.post('/api/gemini/insights', async (req, res) => {
    try {
      const { ledger, budgets, isStudentMode } = req.body;

      const prompt = `You are SpendWise AI, an expert personal finance coach in India for ${isStudentMode ? 'college students' : 'young professionals'}.
Here is the user's current ledger transactions:
${JSON.stringify(ledger || [], null, 2)}

And their monthly budgets and income:
${JSON.stringify(budgets || {}, null, 2)}

Provide:
1. An insightful analysis of their spending patterns (hottest spending categories, cash flow health) in friendly Indian English (can use a touch of warmth).
2. Exactly 3 practical, actionable savings tips tailored to their data and lifestyle (e.g. UPI habits, dining out, subscriptions).

Return a JSON object with:
- "analysis": string (paragraph)
- "tips": array of 3 strings
`;

      const resp = await callWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                analysis: { type: Type.STRING },
                tips: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
            },
          },
        })
      );

      const data = JSON.parse(resp.text || '{}');
      res.json({ success: true, ...data });
    } catch (error: any) {
      console.error('Insights error:', error);
      res.status(500).json({ error: error.message || 'Failed to generate insights' });
    }
  });

  // Chat endpoint supporting English, Hindi, Hinglish
  app.post('/api/gemini/chat', async (req, res) => {
    try {
      const { message, ledger, budgets, isStudentMode } = req.body;

      const systemInstruction = `You are SpendWise AI, a friendly, witty, and smart personal finance assistant for students and young professionals in India.
You support English, Hindi, and Hinglish. Match the user's language style (if they write in Hindi/Hinglish, reply in warm Hinglish/Hindi with English financial terms).
You have access to their current ledger and budgets:
Ledger: ${JSON.stringify(ledger || [])}
Budgets: ${JSON.stringify(budgets || {})}
Student Mode: ${isStudentMode ? 'Active (Student)' : 'Inactive (Young Professional)'}

CRITICAL RULES:
1. Answer budget, spending, savings, and expense queries using their actual ledger and budget numbers.
2. If the user asks about investing in specific stocks, crypto, tax filing, or complex financial instruments, politely decline with a warm note saying: "I only give general budgeting and expense tracking help, not professional tax or stock investment advice!" and pivot back to budgeting.
3. Keep answers concise, helpful, and culturally relatable (mentioning UPI, chai, Zomato/Swiggy, hostel, pocket money, salary if relevant).`;

      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        config: {
          systemInstruction,
        },
      });

      const resp = await callWithRetry(() =>
        chat.sendMessage({
          message: message,
        })
      );

      res.json({ success: true, reply: resp.text });
    } catch (error: any) {
      console.error('Chat error:', error);
      res.status(500).json({ error: error.message || 'Failed to get chat response' });
    }
  });

  // Vite middleware for dev or static files for prod
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${port}`);
  });
}

startServer();
