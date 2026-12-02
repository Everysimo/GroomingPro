from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from app.services.email_service import EmailService
from app.services.whatsapp_service import WhatsAppService
from app.services.telegram_service import TelegramService
from app.models.customer import Customer

bp = Blueprint('debug', __name__)

@bp.route("/test-email", methods=["POST"])
@jwt_required()
def debug_test_email():
    try:
        data = request.get_json()
        email = data.get("email")
        if not email:
            return jsonify({"msg": "Email required"}), 400
            
        success = EmailService.send_email(
            subject="Test Email - Debug System",
            recipients=email,
            template_name="generic",
            body_content="<p>Questa è una email di test inviata dal sistema di debug di GroomMe.</p><p>Se la ricevi, la configurazione SMTP è corretta!</p>"
        )
        
        return jsonify({"msg": "Email accodata per l'invio", "success": success}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@bp.route("/smtp-check", methods=["GET"])
@jwt_required()
def debug_smtp_check():
    """
    Esegue un test di connessione sincrono al server SMTP
    per verificare la configurazione (Host, Port, Auth).
    """
    import smtplib
    import ssl
    from flask import current_app

    results = {
        "step_1_config": "OK",
        "step_2_connection": "PENDING",
        "step_3_starttls": "PENDING",
        "step_4_login": "PENDING",
        "details": {}
    }

    try:
        server = current_app.config.get('MAIL_SERVER')
        port = int(current_app.config.get('MAIL_PORT', 587))
        username = current_app.config.get('MAIL_USERNAME')
        password = current_app.config.get('MAIL_PASSWORD')
        use_tls = str(current_app.config.get('MAIL_USE_TLS', 'true')).lower() == 'true'

        results["details"]["config"] = {
            "server": server,
            "port": port,
            "user": username,
            "use_tls": use_tls,
            "password_set": bool(password)
        }

        # Step 2: Connection
        smtp = None
        try:
            if port == 465:
                context = ssl.create_default_context()
                try:
                    smtp = smtplib.SMTP_SSL(server, port, context=context, timeout=10)
                except ssl.SSLCertVerificationError:
                    results["details"]["ssl_warning"] = "Certificate verification failed. Retrying with unverified context."
                    context = ssl._create_unverified_context()
                    smtp = smtplib.SMTP_SSL(server, port, context=context, timeout=10)
            else:
                smtp = smtplib.SMTP(server, port, timeout=10)
            
            results["step_2_connection"] = "OK"
            smtp.ehlo()
        except Exception as e:
            results["step_2_connection"] = f"FAILED: {str(e)}"
            return jsonify(results), 500

        # Step 3: STARTTLS
        if port != 465 and use_tls:
            try:
                context = ssl.create_default_context()
                smtp.starttls(context=context)
                results["step_3_starttls"] = "OK"
                smtp.ehlo()
            except ssl.SSLCertVerificationError:
                results["details"]["starttls_warning"] = "Certificate verification failed. Retrying with unverified context."
                # Reconnect for unverified
                smtp.quit()
                smtp = smtplib.SMTP(server, port, timeout=10)
                smtp.ehlo()
                context = ssl._create_unverified_context()
                smtp.starttls(context=context)
                results["step_3_starttls"] = "OK (Unverified)"
                smtp.ehlo()
            except Exception as e:
                results["step_3_starttls"] = f"FAILED: {str(e)}"
                return jsonify(results), 500
        else:
            results["step_3_starttls"] = "SKIPPED"

        # Step 4: Login
        try:
            smtp.login(username, password)
            results["step_4_login"] = "OK"
        except Exception as e:
            results["step_4_login"] = f"FAILED: {str(e)}"
            return jsonify(results), 500
        
        smtp.quit()
        return jsonify(results), 200

    except Exception as e:
        results["global_error"] = str(e)
        return jsonify(results), 500

@bp.route("/test-whatsapp", methods=["POST"])
@jwt_required()
def debug_test_whatsapp():
    try:
        data = request.get_json()
        phone = data.get("phone")
        if not phone:
            return jsonify({"msg": "Phone required"}), 400
            
        current_user_id = get_jwt_identity()
        
        # Send Hello World or a basic text
        # WhatsAppService.send_hello_world uses get_base_url(admin_id)
        response = WhatsAppService.send_hello_world(phone, admin_id=current_user_id)
        
        return jsonify(response), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@bp.route("/test-telegram", methods=["POST"])
@jwt_required()
def debug_test_telegram():
    try:
        data = request.get_json()
        phone = data.get("phone")
        if not phone:
            return jsonify({"msg": "Phone required"}), 400
            
        current_user_id = get_jwt_identity()
        
        # Pulizia numero
        phone_clean = ''.join(filter(str.isdigit, str(phone)))
        if not phone_clean:
             return jsonify({"msg": "Formato numero non valido."}), 400

        # Cerca cliente
        customers = Customer.query.filter(
            Customer.admin_id == current_user_id, 
            Customer.phone.like(f"%{phone_clean[-10:]}%")
        ).all()
        
        customer = None
        for c in customers:
            c_phone_clean = ''.join(filter(str.isdigit, c.phone))
            if c_phone_clean.endswith(phone_clean[-10:]):
                customer = c
                break

        if not customer:
            return jsonify({
                "success": False, 
                "msg": f"Nessun cliente trovato con il numero {phone}",
                "step": "find_customer"
            }), 404

        if not customer.telegram_chat_id:
            return jsonify({
                "success": False, 
                "msg": f"Il cliente {customer.name} ({customer.phone}) non ha un Chat ID Telegram. Deve inviare /start {customer.phone} al bot.",
                "step": "check_chat_id"
            }), 400

        # Invia messaggio di test
        success, response = TelegramService.send_message(
            admin_id=current_user_id,
            chat_id=customer.telegram_chat_id,
            text=f"🔧 <b>Messaggio di Test</b>\nCiao {customer.name}, questo è un test automatico del sistema."
        )

        return jsonify({
            "success": success,
            "response": response,
            "customer_name": customer.name,
            "telegram_chat_id": customer.telegram_chat_id
        }), 200 if success else 500

    except Exception as e:
        return jsonify({"error": str(e)}), 500
