import React from 'react';
import { ArrowLeft, Trash2, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';

const DataDeletionInstructions = () => {
  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto bg-white shadow-xl rounded-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-red-600 px-8 py-10 text-white relative overflow-hidden">
          <Link to="/login" className="inline-flex items-center text-red-100 hover:text-white mb-6 transition-colors">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Torna alla Login
          </Link>
          <h1 className="text-3xl font-bold mb-2">Richiesta Eliminazione Dati</h1>
          <p className="text-red-100">Istruzioni per la cancellazione dell'account e dei dati personali.</p>
        </div>

        <div className="p-8 space-y-6 text-gray-700">
          <p>
            In conformità con il GDPR e le policy di Facebook Platform, forniamo agli utenti un metodo semplice e trasparente per richiedere l'eliminazione dei propri dati.
          </p>

          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <Trash2 className="w-5 h-5 text-red-600" />
            Come richiedere l'eliminazione
          </h2>

          <div className="space-y-4">
            <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                <h3 className="font-bold text-gray-800 mb-2">Metodo 1: Tramite Applicazione (Consigliato)</h3>
                <ol className="list-decimal pl-5 space-y-2">
                    <li>Accedi al tuo account GroomMe.</li>
                    <li>Vai su <strong>Impostazioni</strong> nel menu laterale.</li>
                    <li>Seleziona la scheda <strong>Privacy</strong>.</li>
                    <li>Clicca su <strong>Richiedi Eliminazione Account</strong>.</li>
                    <li>Segui la procedura guidata (riceverai un codice di conferma via email).</li>
                </ol>
            </div>

            <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                <h3 className="font-bold text-gray-800 mb-2">Metodo 2: Tramite Email</h3>
                <p className="mb-2">Se non riesci ad accedere al tuo account, puoi inviare una richiesta manuale:</p>
                <ol className="list-decimal pl-5 space-y-2">
                    <li>Invia una email a <a href="mailto:privacy@groomme.it" className="text-blue-600 hover:underline">privacy@groomme.it</a>.</li>
                    <li>Usa come oggetto: "Richiesta Eliminazione Dati - [Il tuo Username/Email]".</li>
                    <li>Il nostro team verificherà la tua identità e procederà alla cancellazione entro 30 giorni.</li>
                </ol>
            </div>
          </div>

          <h2 className="text-xl font-bold text-gray-900 mt-6">Cosa viene eliminato?</h2>
          <ul className="list-disc pl-5 space-y-2">
            <li>Il tuo profilo utente (Nome, Email, Password).</li>
            <li>Le impostazioni del tuo negozio.</li>
            <li>Tutti i clienti e gli animali registrati.</li>
            <li>Tutte le prenotazioni e lo storico appuntamenti.</li>
          </ul>
          
          <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 mt-6">
            <p className="text-sm text-yellow-700">
              <strong>Nota:</strong> Alcuni log di sistema anonimizzati potrebbero essere conservati per un periodo limitato (fino a 90 giorni) per motivi di sicurezza e conformità legale.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DataDeletionInstructions;
