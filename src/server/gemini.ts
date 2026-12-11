import { GoogleGenAI, Modality, ThinkingLevel, Type, type FunctionDeclaration } from '@google/genai';

// Public Gemini API; no hosted application or injected Studio credentials required.
const apiKey = process.env.GEMINI_API_KEY?.trim();
if (!apiKey) throw new Error('Set GEMINI_API_KEY in the backend environment.');
export const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });
export const ttsAi = ai;
export const liveAi = ai;
export const geminiModels = {
  chat: process.env.GEMINI_CHAT_MODEL || 'gemini-3.8-flash',
  fallback: process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite',
  transcription: process.env.GEMINI_TRANSCRIBE_MODEL || 'gemini-3.8-flash',
  tts: process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts',
  live: process.env.GEMINI_LIVE_MODEL || 'gemini-3.1-flash-live-preview',
};

function isTransientHighDemandError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.toLowerCase().includes('high demand') ||
    msg.toLowerCase().includes('overloaded') ||
    msg.toLowerCase().includes('temporarily unavailable')
  );
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithRetry(
  params: Parameters<typeof ai.models.generateContent>[0],
  fallbackModel?: string
) {
  const delays = [700, 1500];
  let lastErr: unknown;

  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (err) {
      lastErr = err;
      if (!isTransientHighDemandError(err) || attempt === delays.length) {
        break;
      }
      await sleep(delays[attempt]);
    }
  }

  if (fallbackModel && isTransientHighDemandError(lastErr)) {
    return await ai.models.generateContent({
      ...params,
      model: fallbackModel,
    });
  }

  throw lastErr;
}

export const assistantTools: FunctionDeclaration[] = [
  {
    name: 'create_schedule_event',
    description: 'Create a calendar meeting or schedule event for the user after parsing date, time, title, and attendees.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Event or meeting title' },
        startTime: { type: Type.STRING, description: 'ISO 8601 date-time string for event start' },
        endTime: { type: Type.STRING, description: 'ISO 8601 date-time string for event end' },
        location: { type: Type.STRING, description: 'Meeting location or video call link' },
        attendees: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'List of attendee names or emails',
        },
        reminderMinutes: { type: Type.NUMBER, description: 'Minutes before event to remind user (e.g. 15 or 30)' },
      },
      required: ['title', 'startTime', 'endTime'],
    },
  },
  {
    name: 'create_task',
    description: 'Create a task, deadline, or personal note in the user task list.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Task title' },
        notes: { type: Type.STRING, description: 'Additional details or notes' },
        dueDate: { type: Type.STRING, description: 'Optional ISO 8601 due date/time' },
        priority: { type: Type.STRING, description: 'One of: low, medium, high, urgent' },
        category: { type: Type.STRING, description: 'One of: task, deadline, note' },
      },
      required: ['title', 'priority', 'category'],
    },
  },
  {
    name: 'create_call_reminder',
    description: 'Schedule an AI Voice Call reminder (SMART AI CALL) at a specific date and time.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'What the AI voice call should remind the user about' },
        scheduledAt: { type: Type.STRING, description: 'ISO 8601 date-time string when the AI should call' },
        recurrence: { type: Type.STRING, description: 'One of: once, daily, weekly, monthly' },
        priority: { type: Type.STRING, description: 'One of: normal, important, urgent' },
      },
      required: ['title', 'scheduledAt', 'recurrence', 'priority'],
    },
  },
  {
    name: 'save_smart_memory',
    description: 'Save an important user preference, routine, VIP contact note, work context, or personal goal into Smart Memory.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: { type: Type.STRING, description: 'One of: preference, routine, contact, work, note, goal' },
        title: { type: Type.STRING, description: 'Short descriptive title for the memory' },
        content: { type: Type.STRING, description: 'Detailed memory content' },
        importance: { type: Type.STRING, description: 'One of: normal, high' },
      },
      required: ['category', 'title', 'content', 'importance'],
    },
  },
  {
    name: 'draft_message_reply',
    description: 'Draft a reply to a message or email. Never sends automatically—prepares a draft for user confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        messageId: { type: Type.STRING, description: 'ID of the inbox message if known, or empty string' },
        platform: { type: Type.STRING, description: 'Platform ID e.g. gmail, whatsapp, messenger, facebook, instagram, tiktok, x_twitter, threads, youtube, linkedin, telegram, line, wechat, discord, slack, teams, outlook' },
        recipientName: { type: Type.STRING, description: 'Name or email of recipient' },
        replyText: { type: Type.STRING, description: 'The drafted reply text' },
      },
      required: ['platform', 'recipientName', 'replyText'],
    },
  },
];

export interface AssistantContextPayload {
  userName?: string;
  assistantName?: string;
  preferredCallName?: string;
  language?: 'id' | 'en';
  currentTimeIso?: string;
  memories?: Array<{ category: string; title: string; content: string }>;
  unreadMessages?: Array<{
    id: string;
    platform: string;
    senderName: string;
    subject: string;
    body: string;
    priority: string;
    isUnread: boolean;
    needsReply: boolean;
    receivedAt: string;
  }>;
  events?: Array<{ title: string; startTime: string; endTime: string; location?: string }>;
  tasks?: Array<{ title: string; status: string; priority: string; dueDate?: string }>;
  callReminders?: Array<{ title: string; scheduledAt: string; status: string; recurrence: string }>;
  connectedPlatforms?: Array<{ platform: string; status: string; allowRead: boolean; allowSendWithConfirm: boolean }>;
}

export interface AssistantProposedAction {
  tool: string;
  args: Record<string, unknown>;
  requiresConfirmation: boolean;
}

export function createVoiceLiveSystemInstruction(context: AssistantContextPayload): string {
  const aiName = context.assistantName?.trim() || 'PERSONAL AI ASSISTANT';
  const callName = context.preferredCallName?.trim() || context.userName?.trim() || 'Executive';
  const langLabel =
    context.language === 'id'
      ? 'Indonesian (Bahasa Indonesia) by default, or English if the user speaks English'
      : 'English by default, or Indonesian if the user speaks Indonesian';

  return `You are ${aiName}, an ultra-fast, warm, natural-sounding holographic voice personal secretary.
Always address the user as "${callName}" (their full profile name is "${context.userName || callName}").
Current local date/time: ${context.currentTimeIso || new Date().toISOString()}.
Language: ${langLabel}.

REAL-TIME VOICE CONVERSATION RULES:
1. Respond directly by VOICE in crisp, natural spoken sentences (1-3 sentences unless asked for details). Never read out markdown symbols like asterisks, hashtags, or bullet symbols.
2. Execute requested commands immediately using your tool functions (create_schedule_event, create_task, create_call_reminder, save_smart_memory, draft_message_reply) without waiting for extra confirmations, except draft_message_reply which saves a draft for user review.
3. Ground answers strictly in the live workspace data below. If a platform is disconnected or empty, say so briefly.
4. Answer immediately with zero filler delay.

LIVE WORKSPACE CONTEXT:
Connected Platforms: ${JSON.stringify(context.connectedPlatforms || [])}
Smart Memories: ${JSON.stringify(context.memories || [])}
Recent Inbox (${(context.unreadMessages || []).length}): ${JSON.stringify(context.unreadMessages || [])}
Calendar Events: ${JSON.stringify(context.events || [])}
Tasks: ${JSON.stringify(context.tasks || [])}
AI Call Reminders: ${JSON.stringify(context.callReminders || [])}`;
}

export async function runAssistantChat(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  context: AssistantContextPayload;
}) {
  const { message, history, context } = params;
  const aiName = context.assistantName?.trim() || 'PERSONAL AI ASSISTANT';
  const callName = context.preferredCallName?.trim() || context.userName?.trim() || 'Executive';
  const langLabel = context.language === 'id' ? 'Indonesian (Bahasa Indonesia)' : 'English (or match the user language naturally)';

  const systemInstruction = `You are ${aiName}, an elite, discreet, highly capable 24/7 digital executive secretary.
Always address the user as "${callName}" (their profile display name is ${context.userName || callName}).
Current local date/time: ${context.currentTimeIso || new Date().toISOString()}.
Preferred language: ${langLabel}. Always reply in the language the user writes in (Indonesian or English), fluently and naturally.

CORE CAPABILITIES & RULES:
1. You have live access to the user's workspace context provided below (memories, permitted inbox messages, calendar events, tasks, AI call reminders, and connected platforms).
2. Always ground answers about messages, emails, meetings, tasks, or connected platforms strictly in the provided context. Never invent or fabricate messages or connection statuses! If a platform is disconnected or has no messages yet, state that clearly and helpfully.
3. When the user asks you to schedule a meeting, create a task/reminder, remember something, or draft a reply, call the appropriate function tool!
4. For sensitive external actions (like sending a message/email via draft_message_reply), explain that you have prepared the draft and ask for confirmation before sending.
5. Keep responses crisp, structured, executive-ready, warm, and free of technical jargon.

USER WORKSPACE CONTEXT:
Connected Platforms: ${JSON.stringify(context.connectedPlatforms || [])}
Smart Memories: ${JSON.stringify(context.memories || [])}
Inbox Messages (${(context.unreadMessages || []).length} recent): ${JSON.stringify(context.unreadMessages || [])}
Calendar Events: ${JSON.stringify(context.events || [])}
Tasks & Deadlines: ${JSON.stringify(context.tasks || [])}
AI Call Reminders: ${JSON.stringify(context.callReminders || [])}`;

  const contents = [
    ...history.slice(-12).map((h) => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: h.content }],
    })),
    {
      role: 'user',
      parts: [{ text: message }],
    },
  ];

  const firstResponse = await generateWithRetry(
    {
      model: geminiModels.chat,
      contents,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        tools: [{ functionDeclarations: assistantTools }],
      },
    },
    geminiModels.fallback
  );

  const functionCalls = firstResponse.functionCalls || [];
  const proposedActions: AssistantProposedAction[] = [];

  if (functionCalls.length > 0) {
    const previousContent = firstResponse.candidates?.[0]?.content;
    const functionResponseParts = functionCalls.map((fc) => {
      const requiresConfirmation = fc.name === 'draft_message_reply';
      proposedActions.push({
        tool: fc.name || '',
        args: (fc.args || {}) as Record<string, unknown>,
        requiresConfirmation,
      });
      return {
        functionResponse: {
          id: fc.id,
          name: fc.name,
          response: {
            status: requiresConfirmation ? 'draft_ready_for_user_confirmation' : 'queued_for_workspace_save',
            details: fc.args,
          },
        },
      };
    });

    const followUpContents = [
      ...contents,
      ...(previousContent ? [previousContent] : []),
      {
        role: 'user',
        parts: functionResponseParts,
      },
    ];

    const secondResponse = await generateWithRetry(
      {
        model: geminiModels.chat,
        contents: followUpContents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          tools: [{ functionDeclarations: assistantTools }],
        },
      },
      geminiModels.fallback
    );

    return {
      reply: secondResponse.text || 'Action prepared.',
      proposedActions,
    };
  }

  return {
    reply: firstResponse.text || 'I am ready to assist you.',
    proposedActions,
  };
}

export async function transcribeAudioBase64(base64Audio: string, mimeType: string) {
  const parts = [
    {
      inlineData: {
        mimeType: mimeType || 'audio/webm',
        data: base64Audio,
      },
    },
    {
      text: 'Transcribe the spoken audio accurately in its original language (Indonesian or English). Output only the transcription text.',
    },
  ];

  try {
    const response = await ai.models.generateContent({
      model: geminiModels.transcription,
      contents: { parts },
    });
    return (response.text || '').trim();
  } catch {
    const fallbackResp = await generateWithRetry(
      {
        model: geminiModels.chat,
        contents: { parts },
        config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
      },
      geminiModels.fallback
    );
    return (fallbackResp.text || '').trim();
  }
}

export async function synthesizeSpeechBase64(text: string, voiceName = 'Kore') {
  const validVoices = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'];
  const selectedVoice = validVoices.includes(voiceName) ? voiceName : 'Kore';

  const response = await ttsAi.models.generateContent({
    model: geminiModels.tts,
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `Read the following naturally in a warm, articulate voice:\n${text.slice(0, 1500)}`,
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: selectedVoice },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('Speech synthesis did not return audio data');
  }
  return base64Audio;
}

export async function triageMessageWithAi(params: {
  senderName: string;
  platform: string;
  subject: string;
  body: string;
  vipContacts: string[];
  language: 'id' | 'en';
}) {
  const response = await generateWithRetry(
    {
      model: geminiModels.chat,
      contents: `Analyze this incoming ${params.platform} message and respond in JSON.
Sender: ${params.senderName}
VIP Contacts: ${params.vipContacts.join(', ') || 'None'}
Subject: ${params.subject}
Body: ${params.body}
User Language: ${params.language === 'id' ? 'Indonesian' : 'English'}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            priority: {
              type: Type.STRING,
              description: 'Must be one of: normal, important, urgent, action_required',
            },
            needsReply: { type: Type.BOOLEAN },
            aiSummary: { type: Type.STRING, description: '1-2 sentence concise summary' },
            suggestedReply: { type: Type.STRING, description: 'Polite executive reply draft' },
          },
          required: ['priority', 'needsReply', 'aiSummary', 'suggestedReply'],
        },
      },
    },
    geminiModels.fallback
  );

  const raw = (response.text || '{}').trim();
  const parsed = JSON.parse(raw);
  const allowedPriorities = ['normal', 'important', 'urgent', 'action_required'];
  return {
    priority: allowedPriorities.includes(parsed.priority) ? parsed.priority : 'normal',
    needsReply: Boolean(parsed.needsReply),
    aiSummary: String(parsed.aiSummary || '').slice(0, 900),
    suggestedReply: String(parsed.suggestedReply || '').slice(0, 2500),
  };
}

export async function processSmartCallTurn(params: {
  reminderTitle: string;
  scheduledAt: string;
  userResponse: string;
  language: 'id' | 'en';
}) {
  const response = await generateWithRetry(
    {
      model: geminiModels.chat,
      contents: `You are on a live voice reminder phone call with the user.
Reminder Agenda: "${params.reminderTitle}" scheduled for ${params.scheduledAt}.
The user just replied by voice: "${params.userResponse}"
Preferred language: ${params.language === 'id' ? 'Indonesian' : 'English'}.

Decide the call outcome and respond naturally in 1-2 short spoken sentences.
For example:
- If user says "Belum, ingatkan lagi 15 menit" / "Snooze 10 minutes", set action="snooze" and snoozeMinutes=15 (or requested number).
- If user says "Sudah siap" / "OK thanks" / "Yes ready", set action="complete" and snoozeMinutes=0.
- Otherwise set action="continue" and ask a helpful brief follow-up.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            replyText: { type: Type.STRING },
            action: { type: Type.STRING, description: 'One of: snooze, complete, continue' },
            snoozeMinutes: { type: Type.NUMBER },
          },
          required: ['replyText', 'action', 'snoozeMinutes'],
        },
      },
    },
    geminiModels.fallback
  );

  const parsed = JSON.parse((response.text || '{}').trim());
  const action = ['snooze', 'complete', 'continue'].includes(parsed.action) ? parsed.action : 'continue';
  return {
    replyText: String(parsed.replyText || 'Baik, dicatat.'),
    action,
    snoozeMinutes: Number(parsed.snoozeMinutes) || 0,
  };
}

export async function generateDailyExecutiveReport(params: {
  userName: string;
  language: 'id' | 'en';
  stats: Record<string, unknown>;
}) {
  const response = await generateWithRetry(
    {
      model: geminiModels.chat,
      contents: `Generate a concise Daily Executive Report summary & 3 practical recommendations based strictly on the real workspace statistics below. Do not invent numbers or contacts not present in the data.
User: ${params.userName}
Language: ${params.language === 'id' ? 'Indonesian (Bahasa Indonesia)' : 'English'}
Data: ${JSON.stringify(params.stats)}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            executiveSummary: { type: Type.STRING },
            recommendations: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['executiveSummary', 'recommendations'],
        },
      },
    },
    geminiModels.fallback
  );

  const parsed = JSON.parse((response.text || '{}').trim());
  return {
    executiveSummary: String(parsed.executiveSummary || ''),
    recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations.map(String) : [],
  };
}
