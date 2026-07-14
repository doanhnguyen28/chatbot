import amqp from "amqplib";
import { logger } from "./logger.js";

export const QUEUES = {
  QUESTIONS: "chat.questions",   // Chat Service -> Orchestrator
  ANSWERS: "chat.answers",       // Orchestrator  -> Chat Service
};

let channel;

export async function connectRabbitMQ() {
  const conn = await amqp.connect(process.env.RABBITMQ_URL || "amqp://localhost:5672");
  channel = await conn.createChannel();
  await channel.assertQueue(QUEUES.QUESTIONS, { durable: true });
  await channel.assertQueue(QUEUES.ANSWERS, { durable: true });
  logger.info("Đã kết nối RabbitMQ");
  return channel;
}

export function publishQuestion(payload) {
  channel.sendToQueue(QUEUES.QUESTIONS, Buffer.from(JSON.stringify(payload)), { persistent: true });
}

export function consumeAnswers(handler) {
  channel.consume(QUEUES.ANSWERS, async (msg) => {
    if (!msg) return;
    try {
      await handler(JSON.parse(msg.content.toString()));
      channel.ack(msg);
    } catch (err) {
      logger.error(`Lỗi xử lý answer: ${err.message}`);
      channel.nack(msg, false, false);
    }
  });
}
