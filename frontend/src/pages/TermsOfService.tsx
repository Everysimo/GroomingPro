import React from 'react';
import { ArrowLeft, Book, CheckCircle, AlertTriangle, Scale, Copyright, HelpCircle } from 'lucide-react';
import { Link } from 'react-router-dom';

const TermsOfService = () => {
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
          
          <h1 className="text-3xl font-bold mb-2">Termini e Condizioni d'Uso</h1>
          <p className="text-indigo-100">Ultimo aggiornamento: {lastUpdated}</p>
        </div>

        {/* Content */}
        <div className="p-8 space-y-8 text-gray-700 leading-relaxed">
          
          <section>
            <h2 className="flex items-center text-xl font-bold text-gray-900 mb-4">
              <Book className="w-6 h-6 text-indigo-600 mr-2" />
              1. Introduzione
            </h2>
            <p>
              Benvenuto su <strong>GroomMe</strong>. I presenti Termini e Condizioni ("Termini") regolano l'accesso e l'utilizzo della nostra applicazione di gestione prenotazioni per toelettatura. Accedendo o utilizzando il Servizio, l'Utente accetta di essere vincolato da questi Termini.
            </p>
          </section>

          <section>
            <h2 className="flex items-center text-xl font-bold text-gray-900 mb-4">
              <CheckCircle className="w-6 h-6 text-indigo-600 mr-2" />
              2. Descrizione del Servizio
            </h2>
            <p>
              GroomMe fornisce una piattaforma digitale che consente agli utenti di:
            </p>
            <ul className="list-disc pl-5 space-y-2 mt-2">
              <li>Prenotare appuntamenti per servizi di toelettatura.</li>
              <li>Gestire i profili dei propri animali domestici.</li>
              <li>Ricevere notifiche e promemoria relativi agli appuntamenti (anche via WhatsApp).</li>
              <li>Consultare la cronologia dei servizi.</li>
            </ul>
          </section>

          <section>
            <h2 className="flex items-center text-xl font-bold text-gray-900 mb-4">
              <AlertTriangle className="w-6 h-6 text-indigo-600 mr-2" />
              3. Responsabilità dell'Utente
            </h2>
            <p className="mb-2">L'Utente si impegna a:</p>
            <ul className="list-disc pl-5 space-y-2">
              <li>Fornire dati veritieri, accurati e aggiornati durante la registrazione e la prenotazione (incluso un numero di telefono valido).</li>
              <li>Mantenere la riservatezza delle proprie credenziali di accesso.</li>
              <li>Utilizzare il servizio in conformità con le leggi vigenti e non per scopi illeciti.</li>
              <li>Non tentare di violare la sicurezza del servizio o accedere a dati di altri utenti.</li>
            </ul>
          </section>

          <section>
            <h2 className="flex items-center text-xl font-bold text-gray-900 mb-4">
              <Scale className="w-6 h-6 text-indigo-600 mr-2" />
              4. Limitazione di Responsabilità
            </h2>
            <p>
              Il Servizio è fornito "così com'è" e "come disponibile". GroomMe non garantisce che il servizio sarà ininterrotto o privo di errori.
              Nei limiti massimi consentiti dalla legge, GroomMe non sarà responsabile per danni diretti, indiretti, incidentali o consequenziali derivanti dall'uso o dall'impossibilità di utilizzare il servizio.
            </p>
          </section>

          <section>
            <h2 className="flex items-center text-xl font-bold text-gray-900 mb-4">
              <Copyright className="w-6 h-6 text-indigo-600 mr-2" />
              5. Proprietà Intellettuale
            </h2>
            <p>
              Il Servizio e tutti i suoi contenuti originali, funzionalità e design sono di proprietà esclusiva di GroomMe e sono protetti dalle leggi sul copyright, marchi e altre leggi sulla proprietà intellettuale.
            </p>
          </section>

          <section>
            <h2 className="flex items-center text-xl font-bold text-gray-900 mb-4">
              <HelpCircle className="w-6 h-6 text-indigo-600 mr-2" />
              6. Modifiche e Contatti
            </h2>
            <p className="mb-4">
              Ci riserviamo il diritto di modificare o sostituire questi Termini in qualsiasi momento. Continuando ad accedere o utilizzare il nostro Servizio dopo che le revisioni diventano effettive, accetti di essere vincolato dai termini modificati.
            </p>
            <p>
              Per qualsiasi domanda riguardante questi Termini, ti preghiamo di contattarci all'indirizzo email di supporto.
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

export default TermsOfService;
