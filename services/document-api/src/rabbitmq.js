import amqp from "amqplib";
import { logger } from "./logger.js";

export const PROCESS_QUEUE = "documents.process";
let channel;

export async function connectRabbitMQ() {
  const conn = await amqp.connect(process.env.RABBITMQ_URL || "amqp://localhost:5672");
  channel = await conn.createChannel();
  await channel.assertQueue(PROCESS_QUEUE, { durable: true });
  logger.info("Đã kết nối RabbitMQ");
}

export function publishProcessJob(payload) {
  channel.sendToQueue(PROCESS_QUEUE, Buffer.from(JSON.stringify(payload)), { persistent: true });
}
