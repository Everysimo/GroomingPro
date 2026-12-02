import io from 'socket.io-client';

const socket = io('http://127.0.0.1:5000');

socket.on('connect', () => {
  console.log('Connected to server, sending test booking...');
  // Non possiamo emettere 'new_booking' dal client verso il server per poi riceverlo indietro 
  // a meno che il server non abbia un echo o un endpoint di test.
  // Tuttavia, possiamo chiamare un endpoint API che genera una prenotazione fake.
});

// Opzione alternativa: Script nodejs lato server per emettere l'evento
