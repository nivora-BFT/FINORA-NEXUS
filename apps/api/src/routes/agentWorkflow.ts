import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  approveAndExecuteProposal,
  approveProposal,
  cancelProposal,
  editProposal,
  executeApprovedProposal,
  getOrCreateMandate,
  listAgentProposals,
  rejectProposal,
  runWealthAgentProposal,
  updateMandate,
} from "../services/wealthAgentWorkflow.js";

const querySchema = z.object({
  portfolioId: z.string().uuid().optional(),
});

const headerSchema = z.object({
  "x-investor-id": z.string().uuid().optional(),
});

const mandatePatchSchema = z.object({
  portfolioId: z.string().uuid().optional(),
  isPaused: z.boolean().optional(),
  maxSingleTradeInr: z.number().min(1000).max(5_000_000).optional(),
  minCashReserveInr: z.number().min(0).max(5_000_000).optional(),
  driftThresholdPct: z.number().min(1).max(50).optional(),
});

const proposalParamsSchema = z.object({
  proposalId: z.string().uuid(),
});

const editProposalSchema = z.object({
  orders: z
    .array(
      z.object({
        instrumentId: z.string().uuid(),
        quantity: z.number().positive(),
      }),
    )
    .min(1),
});

const reasonBodySchema = z
  .object({
    reason: z.string().trim().max(400).optional(),
  })
  .optional();

export async function agentWorkflowRoutes(app: FastifyInstance) {
  app.get("/api/agent/mandate", async (req, reply) => {
    const query = querySchema.parse(req.query);
    const headers = headerSchema.parse(req.headers);
    const data = await getOrCreateMandate(query.portfolioId, headers["x-investor-id"]);
    return reply.send({ success: true, data, timestamp: new Date().toISOString() });
  });

  app.patch("/api/agent/mandate", async (req, reply) => {
    const body = mandatePatchSchema.parse(req.body);
    const headers = headerSchema.parse(req.headers);
    const data = await updateMandate(body, headers["x-investor-id"]);
    return reply.send({ success: true, data, timestamp: new Date().toISOString() });
  });

  app.get("/api/agent/proposals", async (req, reply) => {
    const query = querySchema.parse(req.query);
    const headers = headerSchema.parse(req.headers);
    const data = await listAgentProposals(query.portfolioId, headers["x-investor-id"]);
    return reply.send({ success: true, data, timestamp: new Date().toISOString() });
  });

  app.post("/api/agent/run", async (req, reply) => {
    const query = querySchema.parse(req.query);
    const headers = headerSchema.parse(req.headers);
    const data = await runWealthAgentProposal(query.portfolioId, headers["x-investor-id"]);
    return reply.code(201).send({ success: true, data, timestamp: new Date().toISOString() });
  });

  app.patch("/api/agent/proposals/:proposalId", async (req, reply) => {
    const params = proposalParamsSchema.parse(req.params);
    const body = editProposalSchema.parse(req.body);
    const headers = headerSchema.parse(req.headers);
    const data = await editProposal(params.proposalId, body, headers["x-investor-id"]);
    return reply.send({ success: true, data, timestamp: new Date().toISOString() });
  });

  app.post("/api/agent/proposals/:proposalId/approve", async (req, reply) => {
    const params = proposalParamsSchema.parse(req.params);
    const headers = headerSchema.parse(req.headers);
    const data = await approveProposal(params.proposalId, headers["x-investor-id"]);
    return reply.send({ success: true, data, timestamp: new Date().toISOString() });
  });

  app.post("/api/agent/proposals/:proposalId/execute", async (req, reply) => {
    const params = proposalParamsSchema.parse(req.params);
    const headers = headerSchema.parse(req.headers);
    const data = await executeApprovedProposal(params.proposalId, headers["x-investor-id"]);
    return reply.send({ success: true, data, timestamp: new Date().toISOString() });
  });

  app.post("/api/agent/proposals/:proposalId/approve-execute", async (req, reply) => {
    const params = proposalParamsSchema.parse(req.params);
    const headers = headerSchema.parse(req.headers);
    const data = await approveAndExecuteProposal(params.proposalId, headers["x-investor-id"]);
    return reply.send({ success: true, data, timestamp: new Date().toISOString() });
  });

  app.post("/api/agent/proposals/:proposalId/reject", async (req, reply) => {
    const params = proposalParamsSchema.parse(req.params);
    const body = reasonBodySchema.parse(req.body);
    const headers = headerSchema.parse(req.headers);
    const data = await rejectProposal(params.proposalId, headers["x-investor-id"], body?.reason);
    return reply.send({ success: true, data, timestamp: new Date().toISOString() });
  });

  app.post("/api/agent/proposals/:proposalId/cancel", async (req, reply) => {
    const params = proposalParamsSchema.parse(req.params);
    const body = reasonBodySchema.parse(req.body);
    const headers = headerSchema.parse(req.headers);
    const data = await cancelProposal(params.proposalId, headers["x-investor-id"], body?.reason);
    return reply.send({ success: true, data, timestamp: new Date().toISOString() });
  });
}
