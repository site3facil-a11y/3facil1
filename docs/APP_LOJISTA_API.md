# API do App Externo — Foco Lojista (3Fácil)

Documentação objetiva das rotas REST para consumo pelo aplicativo externo do lojista, cobrindo **Autenticação**, **Dashboard**, **Anúncios**, **Mensagens (Inbox)** e **CRM**.

Modelos de loja suportados: `veiculo`, `imovel`, `produto`, `servico`.

---

## 1. Autenticação (JWT Bearer)

Todas as rotas protegidas aceitam o cabeçalho HTTP:
```http
Authorization: Bearer <token>
```

### Login
- `POST /api/auth/login`
- Body JSON: `{ "email": "loja@exemplo.com", "password": "..." }`
- Resposta `200`:
  ```json
  {
    "success": true,
    "token": "<jwt>",
    "accessToken": "<jwt>",
    "user": {
      "id": "...",
      "name": "...",
      "email": "...",
      "role": "lojista",
      "storeId": "store-..."
    }
  }
  ```

### Sessão Atual
- `GET /api/auth/me`
- Headers: `Authorization: Bearer <token>`

---

## 2. Dashboard do Lojista

### Resumo Consolidado
- `GET /api/app/lojista/dashboard`
- Headers: `Authorization: Bearer <token>`
- Retorna:
  - `store`: dados principais da loja (`id`, `name`, `slug`, `type`, `whatsapp`, `isPublished`, `subscriptionStatus`)
  - `itemsStats`: `{ total, active, featured }`
  - `crmStats`: `{ total, pipelineValue, unreadLeads, unreadMessages, byStatus }`
  - `recentLeads`: últimos 5 leads/conversas com `unreadCount` e `lastMessagePreview`

---

## 3. Anúncios (Catálogo da Loja)

### Listar Anúncios (Paginado e Filtrado)
- `GET /api/items?page=1&limit=20&q=&status=&featured=&itemType=`
- Escopo automático para `storeId` do lojista autenticado.
- Resposta `200`: `{ "success": true, "items": [...], "total": 42, "page": 1, "limit": 20, "totalPages": 3 }`

### Detalhe do Anúncio
- `GET /api/items/:id`
- Valida propriedade da loja (`403` se pertencer a outra loja).

### Criar / Atualizar / Excluir Anúncio
- `POST /api/items` (criação ou upsert)
- `PUT /api/items/:id` (edição)
- `DELETE /api/items/:id` (exclusão com limpeza de mídias)
- Upload de imagens: `POST /api/uploads` (`multipart/form-data`, campo `image` ou `file`)

---

## 4. Mensagens & Inbox (Atendimento ao Cliente)

### Listar Caixa de Entrada (Conversas)
- `GET /api/app/lojista/inbox?page=1&limit=20&unreadOnly=false&q=`
- Ordenada pela última interação (`lastMessageAt`).
- Resposta `200`: `{ "success": true, "items": [...], "total": 12, "page": 1, "limit": 20, "totalPages": 1, "unreadTotal": 3 }`

### Listar Histórico de Mensagens de um Lead
- `GET /api/leads/:id/messages?page=1&limit=100`
- Retorna mensagens em ordem cronológica (`senderRole`: `'cliente' | 'lojista' | 'sistema'`).

### Enviar Resposta ou Nota Interna
- `POST /api/leads/:id/messages`
- Body JSON:
  ```json
  {
    "content": "Olá! O veículo ainda está disponível para visita hoje às 15h.",
    "channel": "app",
    "subject": "Opcional, usado quando channel = email"
  }
  ```
- Valores de `channel`: `'app'` | `'email'` (também dispara e-mail para `lead.clientEmail` quando válido) | `'whatsapp_log'` | `'nota_interna'`.
- Também marca mensagens pendentes do cliente como lidas automaticamente.

### Marcar Conversa como Lida
- `PATCH /api/leads/:id/read`
- Resposta `200`: `{ "success": true, "leadId": "...", "markedRead": 1, "lastReadAt": "..." }`

---

## 5. CRM (Funil & Gestão de Leads)

### Listar Leads / Funil (Paginado)
- `GET /api/leads?paginated=true&page=1&limit=20&status=&q=`
- (Sem parâmetros de paginação mantém retorno em array para compatibilidade com o painel web).

### Detalhe do Lead + Mensagens
- `GET /api/leads/:id`

### Atualizar Etapa e/ou Anotações Internas no CRM
- `PATCH /api/leads/:id` (ou `PUT /api/leads/:id`)
- Body JSON:
  ```json
  {
    "status": "em_contato",
    "notes": "Cliente interessado em financiamento em 48x."
  }
  ```
- Status aceitos: `'novo'`, `'em_contato'`, `'em_atendimento'`, `'proposta_enviada'`, `'fechado'`, `'arquivado'`, `'atendido'`, `'perdido'`, `'aprovado'`, `'cancelado'`.

### Excluir Lead
- `DELETE /api/leads/:id`
