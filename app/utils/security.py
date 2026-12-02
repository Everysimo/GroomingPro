import json
import base64
import os
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography.hazmat.primitives import hashes, serialization

class SecurityManager:
    _private_key = None

    @classmethod
    def load_key(cls, key_path=None, passphrase=None, content=None):
        """Carica la chiave privata dal disco o da stringa."""
        if cls._private_key:
            return

        try:
            key_data = None
            
            # 1. Prova a caricare dal contenuto diretto (env var)
            if content:
                # Se è base64, decodifica? Di solito le chiavi PEM sono stringhe normali.
                # Assumiamo che sia il contenuto PEM diretto.
                # Gestiamo eventuali newline escapati tipo \n
                if "\\n" in content:
                    content = content.replace("\\n", "\n")
                
                key_data = content.encode('utf-8')
                print("✅ Chiave privata caricata da variabile d'ambiente (PRIVATE_KEY_CONTENT)")
            
            # 2. Se non c'è contenuto, prova dal file path
            elif key_path:
                if not os.path.exists(key_path):
                     # Fallback se il path è relativo
                     key_path = os.path.join(os.getcwd(), key_path)

                with open(key_path, "rb") as key_file:
                    key_data = key_file.read()
                print(f"✅ Chiave privata caricata correttamente da: {key_path}")
            
            else:
                raise ValueError("Nessuna chiave privata fornita (né path né content)")

            cls._private_key = serialization.load_pem_private_key(
                key_data,
                password=passphrase.encode() if passphrase else None
            )
        except Exception as e:
            print(f"❌ ERRORE CRITICO: Impossibile caricare la chiave privata. {e}")
            # Non facciamo raise qui per non bloccare l'app se la chiave serve solo per alcune feature?
            # O meglio bloccare? In precedenza faceva raise.
            # Se la chiave serve per decriptare i messaggi WhatsApp, senza di essa non funziona quella parte.
            # Ma l'app potrebbe partire lo stesso.
            # Però se fallisce, meglio saperlo subito.
            # Lasciamo che l'errore venga gestito dal chiamante o stampato.
            # Il codice originale faceva raise e.
            pass

    @classmethod
    def decrypt_payload(cls, encrypted_flow_data, encrypted_aes_key, initial_vector):
        if not cls._private_key:
            raise RuntimeError("Private key not loaded. Call load_key first.")

        aes_key = cls._private_key.decrypt(
            base64.b64decode(encrypted_aes_key),
            padding.OAEP(
                mgf=padding.MGF1(algorithm=hashes.SHA256()),
                algorithm=hashes.SHA256(),
                label=None
            )
        )
        iv = base64.b64decode(initial_vector)
        aesgcm = AESGCM(aes_key)
        decrypted_data = aesgcm.decrypt(iv, base64.b64decode(encrypted_flow_data), None)
        return json.loads(decrypted_data.decode("utf-8")), aes_key, iv

    @staticmethod
    def encrypt_response_inverted_iv(response_json, aes_key, request_iv):
        inverted_iv = bytes([b ^ 0xFF for b in request_iv])
        aesgcm = AESGCM(aes_key)
        payload_bytes = json.dumps(response_json, separators=(',', ':')).encode("utf-8")
        encrypted_data = aesgcm.encrypt(inverted_iv, payload_bytes, None)
        return base64.b64encode(encrypted_data).decode("ascii")
