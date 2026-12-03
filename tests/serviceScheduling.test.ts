import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/server/app.js';
import { diskStorage } from '../server/diskStorage.js';
import { generateToken, hashPassword } from '../server/authService.js';

const app = createApp();

let ownerServToken: string;
let outsiderToken: string;
let createdAppointmentId: string;

describe('API de Agendamento de Serviços (/api/leads & PATCH /api/leads/:id)', () => {
  beforeAll(async () => {
    const hashedPw = await hashPassword('password123');

    diskStorage.saveAccount({
      id: 'user-serv-sched',
      email: 'prestador-sched@teste.com',
      password_hash: hashedPw,
      role: 'lojista',
      loja_id: 'store-serv-sched',
      failed_attempts: 0,
      locked_until: null,
      created_at: new Date().toISOString(),
    });

    diskStorage.saveAccount({
      id: 'user-serv-outsider',
      email: 'outro-prestador@teste.com',
      password_hash: hashedPw,
      role: 'lojista',
      loja_id: 'store-serv-other',
      failed_attempts: 0,
      locked_until: null,
      created_at: new Date().toISOString(),
    });

    diskStorage.saveStore({
      id: 'store-serv-sched',
      name: 'Studio Arch & Design',
      slug: 'studio_arch_sched',
      type: 'servico',
      isPublished: true,
      whatsapp: '11988887777',
      email: 'agenda@studioarch.com',
      city: 'São Paulo',
      state: 'SP',
      monthlyFee: 30,
      subscriptionStatus: 'ativo',
    } as any);

    diskStorage.saveStore({
      id: 'store-serv-other',
      name: 'Outra Empresa Serviços',
      slug: 'outra_empresa_serv',
      type: 'servico',
      isPublished: true,
      whatsapp: '11977776666',
      monthlyFee: 30,
      subscriptionStatus: 'ativo',
    } as any);

    diskStorage.saveItem({
      id: 'serv-item-1',
      storeId: 'store-serv-sched',
      itemType: 'servico',
      title: 'Consultoria Express de Iluminação',
      price: 790,
      priceType: 'fixo',
      estimatedDuration: '1h30',
      description: 'Sessão estratégica personalizada',
      category: 'Consultoria',
      status: 'ativo',
      images: [],
    } as any);

    ownerServToken = generateToken({
      sub: 'user-serv-sched',
      role: 'lojista',
      storeId: 'store-serv-sched',
    });

    outsiderToken = generateToken({
      sub: 'user-serv-outsider',
      role: 'lojista',
      storeId: 'store-serv-other',
    });
  });

  it('cria agendamento de serviço forçando appointmentStatus pendente mesmo se cliente tentar forjar confirmado', async () => {
    const res = await request(app)
      .post('/api/leads')
      .send({
        storeId: 'store-serv-sched',
        itemId: 'serv-item-1',
        itemTitle: 'Consultoria Express de Iluminação',
        itemType: 'servico',
        itemPrice: 790,
        proposalValue: 790,
        clientName: 'Juliana Mendes',
        clientPhone: '11991234567',
        clientEmail: 'juliana@cliente.com',
        clientMessage: 'Prefiro atendimento à tarde',
        paymentMethod: 'pix',
        preferredDate: '2026-12-15',
        preferredPeriod: 'tarde',
        preferredTime: '15:00',
        serviceLocationType: 'online',
        appointmentStatus: 'confirmado',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.lead.appointmentStatus).toBe('pendente');
    expect(res.body.lead.status).toBe('novo');
    expect(res.body.lead.preferredDate).toBe('2026-12-15');
    expect(res.body.lead.preferredTime).toBe('15:00');
    expect(res.body.lead.preferredPeriod).toBe('tarde');
    expect(res.body.lead.serviceLocationType).toBe('online');

    createdAppointmentId = res.body.lead.id;
  });

  it('bloqueia acesso não autorizado ou de outra loja no PATCH /api/leads/:id', async () => {
    const unauthRes = await request(app)
      .patch(`/api/leads/${createdAppointmentId}`)
      .send({ appointmentStatus: 'confirmado', status: 'em_contato' });
    expect(unauthRes.status).toBe(401);

    const outsiderRes = await request(app)
      .patch(`/api/leads/${createdAppointmentId}`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ appointmentStatus: 'confirmado', status: 'em_contato' });
    expect(outsiderRes.status).toBe(403);
  });

  it('permite ao prestador dono confirmar e depois reagendar com registro na timeline do CRM', async () => {
    const confirmRes = await request(app)
      .patch(`/api/leads/${createdAppointmentId}`)
      .set('Authorization', `Bearer ${ownerServToken}`)
      .send({
        status: 'em_contato',
        appointmentStatus: 'confirmado',
        preferredDate: '2026-12-15',
        preferredPeriod: 'tarde',
        preferredTime: '15:00',
        serviceLocationType: 'online',
        notifyEmail: false,
      });

    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.success).toBe(true);
    expect(confirmRes.body.lead.appointmentStatus).toBe('confirmado');
    expect(confirmRes.body.lead.status).toBe('em_contato');

    const rescheduleRes = await request(app)
      .patch(`/api/leads/${createdAppointmentId}`)
      .set('Authorization', `Bearer ${ownerServToken}`)
      .send({
        status: 'em_contato',
        appointmentStatus: 'reagendado',
        preferredDate: '2026-12-18',
        preferredPeriod: 'manha',
        preferredTime: '10:30',
        serviceLocationType: 'estabelecimento',
        appointmentNote: 'Ajustado conforme agenda do arquiteto',
        notifyEmail: false,
      });

    expect(rescheduleRes.status).toBe(200);
    expect(rescheduleRes.body.success).toBe(true);
    expect(rescheduleRes.body.lead.appointmentStatus).toBe('reagendado');
    expect(rescheduleRes.body.lead.preferredDate).toBe('2026-12-18');
    expect(rescheduleRes.body.lead.preferredTime).toBe('10:30');
    expect(rescheduleRes.body.lead.preferredPeriod).toBe('manha');
    expect(rescheduleRes.body.lead.serviceLocationType).toBe('estabelecimento');
    expect(rescheduleRes.body.lead.appointmentNote).toBe('Ajustado conforme agenda do arquiteto');

    const messagesRes = await request(app)
      .get(`/api/leads/${createdAppointmentId}/messages`)
      .set('Authorization', `Bearer ${ownerServToken}`);
    expect(messagesRes.status).toBe(200);
    expect(
      messagesRes.body.messages.some((m: any) =>
        String(m.content).includes('Agendamento reagendado para 18/12/2026 às 10:30')
      )
    ).toBe(true);
  });

  it('rejeita appointmentStatus inválido com HTTP 400', async () => {
    const res = await request(app)
      .patch(`/api/leads/${createdAppointmentId}`)
      .set('Authorization', `Bearer ${ownerServToken}`)
      .send({
        appointmentStatus: 'invalido',
      });

    expect(res.status).toBe(400);
  });
});
