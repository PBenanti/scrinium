/* Esportazione sintetica, con la forma pubblicamente documentata dell'esportazione di claude.ai.
   Da confrontare con un'esportazione reale prima di considerare chiuso il parser. */
exports.conversations = [
  { uuid: 'aaaaaaaa-1111-4111-8111-000000000001', name: 'Algoretica e governance', summary: '', created_at: '2026-12-01T09:00:00.000Z', updated_at: '2026-12-02T10:00:00.000Z', account: { uuid: 'acc' }, project_uuid: 'pppppppp-2222-4222-8222-000000000001',
    chat_messages: [
      { uuid: 'm1', text: '', sender: 'human', created_at: '2026-12-01T09:00:00.000Z', content: [{ type: 'text', text: 'Scrivimi una scaletta sull’algoretica per il corso.' }], attachments: [{ file_name: 'appunti.txt', file_size: 20, file_type: 'txt', extracted_content: 'Appunti di lezione' }], files: [] },
      { uuid: 'm2', text: '', sender: 'assistant', created_at: '2026-12-01T09:01:00.000Z', content: [{ type: 'thinking', thinking: 'ragiono' }, { type: 'text', text: 'Ecco la scaletta: 1. Tecnica e potere.' }, { type: 'tool_use', name: 'web_search', input: { query: 'algoretica' } }, { type: 'tool_result', name: 'web_search', content: [{ type: 'text', text: 'risultato' }] }], attachments: [], files: [] }
    ] },
  { uuid: 'aaaaaaaa-1111-4111-8111-000000000002', name: '', created_at: '2026-11-20T09:00:00.000Z', updated_at: '2026-11-20T09:05:00.000Z',
    chat_messages: [ { uuid: 'm3', text: 'Domanda semplice ```con backtick```', sender: 'human', created_at: '2026-11-20T09:00:00.000Z', attachments: [], files: [{ file_name: 'foto.png' }] } ] }
];
exports.projects = [
  { uuid: 'pppppppp-2222-4222-8222-000000000001', name: 'Corso EMH6: Etica degli affari', description: 'Dispense del corso', is_private: true, is_starter_project: false, prompt_template: 'Rispondi in italiano, registro accademico.', created_at: '2026-10-01T00:00:00Z', updated_at: '2026-12-02T00:00:00Z',
    docs: [ { uuid: 'd1', filename: 'Sillabo.md', content: '# Sillabo\nSettimana 1', created_at: '2026-10-01T00:00:00Z' }, { uuid: 'd2', filename: 'Crane-Matten.pdf', content: '', created_at: '2026-10-01T00:00:00Z' } ] }
];
exports.memories = [ { conversations_memory: 'Paolo insegna etica degli affari.', project_memories: { 'pppppppp-2222-4222-8222-000000000001': 'Il corso dura 12 settimane.' }, account_uuid: 'acc' } ];
exports.users = [ { uuid: 'acc', full_name: 'Paolo', email_address: 'x@example.org' } ];
