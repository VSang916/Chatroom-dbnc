const { Kafka } = require('kafkajs');
const { pubsubManager } = require('../redis');

const kafka = new Kafka({
  clientId: 'chillin-api',
  brokers: ['kafka:9092'] // Trỏ tới container kafka
});

// Mỗi container API dùng chung 1 group id để Kafka tự động chia tải, 
// hoặc dùng id random để cả 2 server đều nhận được thông báo
const consumer = kafka.consumer({ groupId: `chat-group-${Math.random()}` });

const startKafkaConsumer = async (io) => {
  await consumer.connect();
  // Subscribe vào topic do Debezium tạo ra
  await consumer.subscribe({ topic: 'dbserver1.public.messages', fromBeginning: false });

  await consumer.run({
    eachMessage: async ({ topic, partition, message }) => {
      const event = JSON.parse(message.value.toString());

      // op === 'c' nghĩa là Create (Insert mới)
      if (event && event.payload && event.payload.op === 'c') {
        const dbMessage = event.payload.after;
        
        // Format lại data cho giống chuẩn Socket.io của hệ thống
        const formattedMessage = {
          id: dbMessage.id,
          roomId: dbMessage.room_name,
          user: dbMessage.username,
          text: dbMessage.text,
          timestamp: dbMessage.timestamp,
          isEdited: false
        };

        console.log(`[KAFKA CONSUMER] Đã nhận tin nhắn từ DB: ${dbMessage.text}`);

        const roomName = dbMessage.room_name;

        // Bắn WebSocket xuống cho các user trong phòng
        io.to(roomName).emit('message:new', {
          message: formattedMessage,
          sender: { id: dbMessage.username, username: dbMessage.username }
        });

        // Bắn vào Redis Pub/Sub để đồng bộ giữa API Server 1 và 2 (do Socket.io adapter có thể chưa phủ hết)
        await pubsubManager.publishToRoom(roomName, formattedMessage);
      }
    },
  });
};

module.exports = { startKafkaConsumer };