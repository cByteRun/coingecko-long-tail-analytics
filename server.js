import { createApp } from './src/app.js';
import { startScheduler } from './src/scheduler.js';
const host = process.env.HOST || '127.0.0.1';
const server = createApp().listen(Number(process.env.PORT || 4173), host, (error) => {
  if (error) {
    console.error('Unable to start Solana Alpha Desk:', error.message);
    process.exitCode = 1;
    return;
  }
  console.log('Solana Alpha Desk · http://' + host + ':' + server.address().port);
});
server.on('close', startScheduler());
