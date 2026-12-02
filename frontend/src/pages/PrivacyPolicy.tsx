import React from 'react';
import { ArrowLeft, Shield, Lock, Eye, FileText, Mail, Phone, Server } from 'lucide-react';
import { Link } from 'react-router-dom';

const PrivacyPolicy = () => {
  const lastUpdated = new Date().toLocaleDateString('it-IT', { year: 'numeric', month: 'long', day: 'numeric' });

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto bg-white shadow-xl rounded-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-indigo-600 px-8 py-10 text-white relative overflow-hidden">
          <div className="absolute top-0 right-0 -mt-10 -mr-10 w-40 h-40 bg-white opacity-10 rounded-full blur-2xl"></div>
          <div className="absolute bottom-0 left-0 -mb-10 -ml-10 w-40 h-40 bg-white opacity-10 rounded-full blur-2xl"></div>
          
          <Link to="/login" className="inline-flex items-center text-indigo-100 hover:text-white mb-6 transition-colors">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Torna alla Login
          </Link>
          
          <h1 className="text-3xl font-bold mb-2">Informativa sulla Privacy</h1>
          <p className="text-indigo-100">Ultimo aggiornamento: {lastUpdated}</p>
        </div>

        {/* Content */}
        <div className="p-8 space-y-8 text-gray-700 leading-relaxed">
          
          <section>
            <h2 className="flex items-center text-xl font-bold text-gray-900 mb-4">
              <Shield className="w-6 h-6 text-indigo-600 mr-2" />
              1. Titolare del Trattamento dei Dati
            </h2>
            <p className="mb-2">
              <strong>GroomMe</strong><br />
              Indirizzo: [Inserire Indirizzo Completo]<br />
              Email di contatto: [Inserire Email]<br />
            </p>
          </section>

          <section>
            <h2 className="flex items-center text-xl font-bold text-gray-900 mb-4">
              <Eye className="w-6 h-6 text-indigo-600 mr-2" />
              2. Tipologie di Dati raccolti
            </h2>
            <p className="mb-4">
              Fra i Dati Personali raccolti da questa Applicazione, in modo autonomo o tramite terze parti, ci sono:
            </p>
            <ul className="list-disc pl-5 space-y-2">
              <li><strong>Dati di contatto:</strong> Nome, Cognome, Numero di Telefono, Indirizzo Email.</li>
              <li><strong>Dati di utilizzo:</strong> Log di sistema, indirizzi IP, orari delle richieste.</li>
              <li><strong>Dati relativi agli animali:</strong> Nome, razza, taglia e preferenze di toelettatura (non considerati dati personali sensibili, ma trattati con riservatezza).</li>
            </ul>
            <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mt-4">
              <p className="text-sm text-blue-700">
                <strong>Nota importante sui Numeri di Telefono:</strong> I numeri di telefono vengono raccolti per la gestione delle prenotazioni e per l'invio di notifiche di servizio (conferme, promemoria) tramite WhatsApp Business API.
              </p>
            </div>
          </section>

          <section>
            <h2 className="flex items-center text-xl font-bold text-gray-900 mb-4">
              <FileText className="w-6 h-6 text-indigo-600 mr-2" />
              3. Finalità del Trattamento
            </h2>
            <p>I Dati dell'Utente sono raccolti per consentire al Titolare di fornire il Servizio, adempiere agli obblighi di legge, rispondere a richieste o azioni esecutive, tutelare i propri diritti ed interessi (o quelli di Utenti o di terze parti), individuare eventuali attività dolose o fraudolente, nonché per le seguenti finalità:</p>
            <ul className="list-disc pl-5 space-y-2 mt-4">
              <li><strong>Gestione contatti e invio di messaggi:</strong> Per comunicare con l'Utente tramite telefono o WhatsApp riguardo appuntamenti e servizi.</li>
              <li><strong>Registrazione ed autenticazione:</strong> Per permettere l'accesso all'area riservata.</li>
              <li><strong>Gestione delle prenotazioni:</strong> Per organizzare e gestire gli appuntamenti di toelettatura.</li>
            </ul>
          </section>

          <section>
            <h2 className="flex items-center text-xl font-bold text-gray-900 mb-4">
              <Server className="w-6 h-6 text-indigo-600 mr-2" />
              4. Modalità e Luogo del Trattamento
            </h2>
            <p className="mb-4">
              Il Titolare adotta le opportune misure di sicurezza volte ad impedire l’accesso, la divulgazione, la modifica o la distruzione non autorizzate dei Dati Personali.
              Il trattamento viene effettuato mediante strumenti informatici e/o telematici, con modalità organizzative e con logiche strettamente correlate alle finalità indicate.
            </p>
            <p>
              I dati sono trattati presso le sedi operative del Titolare ed in ogni altro luogo in cui le parti coinvolte nel trattamento siano localizzate. I dati sono ospitati su infrastrutture cloud sicure (es. Render, Vercel) conformi agli standard di sicurezza internazionali.
            </p>
          </section>

          <section>
            <h2 className="flex items-center text-xl font-bold text-gray-900 mb-4">
              <Lock className="w-6 h-6 text-indigo-600 mr-2" />
              5. Diritti dell'Utente
            </h2>
            <p className="mb-4">
              Gli Utenti possono esercitare determinati diritti con riferimento ai Dati trattati dal Titolare. In particolare, l'Utente ha il diritto di:
            </p>
            <ul className="list-disc pl-5 space-y-2">
              <li><strong>Revocare il consenso</strong> in ogni momento.</li>
              <li><strong>Opporsi al trattamento</strong> dei propri Dati.</li>
              <li><strong>Accedere ai propri Dati</strong> e ottenerne una copia.</li>
              <li><strong>Verificare e chiedere la rettificazione</strong> dei propri Dati.</li>
              <li><strong>Ottenere la limitazione del trattamento</strong>.</li>
              <li><strong>Ottenere la cancellazione o rimozione</strong> dei propri Dati Personali.</li>
              <li><strong>Ricevere i propri Dati o farli trasferire</strong> ad altro titolare (Portabilità).</li>
              <li><strong>Proporre reclamo</strong> all'autorità di controllo della protezione dei dati personali.</li>
            </ul>
          </section>

          <section>
            <h2 className="flex items-center text-xl font-bold text-gray-900 mb-4">
              <Mail className="w-6 h-6 text-indigo-600 mr-2" />
              6. Contatti
            </h2>
            <p>
              Per esercitare i diritti dell'Utente, o per qualsiasi domanda relativa a questa privacy policy, gli Utenti possono indirizzare una richiesta agli estremi di contatto del Titolare indicati in questo documento.
            </p>
          </section>

        </div>
        
        {/* Footer */}
        <div className="bg-gray-50 px-8 py-6 border-t border-gray-100 text-center text-sm text-gray-500">
          <p>© {new Date().getFullYear()} GroomMe. Tutti i diritti riservati.</p>
        </div>
      </div>
    </div>
  );
};

export default PrivacyPolicy;
