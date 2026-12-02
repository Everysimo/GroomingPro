from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from datetime import datetime, date
from sqlalchemy import extract
from app import db
from app.models.admin import Admin
from app.models.auto_messages import AutoMessage, AutoMessageSettings, AutoMessageSend, AutomationRule

bp = Blueprint('auto_messages', __name__)

@bp.route("", methods=["GET"])
@jwt_required()
def list_auto_messages():
    """
    GET /api/auto-messages
    Restituisce lo stato del servizio e la lista dei template di messaggi dell'admin autenticato.
    Response: { serviceEnabled: bool, messages: AutoMessage[] }
    """
    current_user_id = get_jwt_identity()
    admin = Admin.query.get(current_user_id)
    if not admin:
        return jsonify({"msg": "User not found"}), 404

    settings = AutoMessageSettings.query.get(admin.id)
    if not settings:
        settings = AutoMessageSettings(admin_id=admin.id, service_enabled=True, quota_total=50)
        db.session.add(settings)
        db.session.commit()

    messages = AutoMessage.query.filter_by(admin_id=admin.id).order_by(AutoMessage.created_at.desc()).all()
    return jsonify({
        "serviceEnabled": bool(settings.service_enabled),
        "messages": [m.to_dict() for m in messages]
    })


@bp.route("", methods=["POST"])
@jwt_required()
def create_auto_message():
    """
    POST /api/auto-messages
    Crea un nuovo template di messaggio.
    Body: { title?: string, content: string, offset_minutes?: number, is_active?: boolean }
    """
    current_user_id = get_jwt_identity()
    admin = Admin.query.get(current_user_id)
    if not admin:
        return jsonify({"msg": "User not found"}), 404

    data = request.get_json() or {}
    content = data.get("content")
    if not content or not isinstance(content, str) or not content.strip():
        return jsonify({"msg": "content è obbligatorio"}), 400

    title = data.get("title")
    offset_minutes = data.get("offset_minutes")
    is_active = data.get("is_active", True)
    
    # New fields
    message_type = data.get("message_type", "reminder")
    frequency = data.get("frequency")
    scheduled_time = data.get("scheduled_time")
    recipients_type = data.get("recipients_type")
    manual_recipients = data.get("manual_recipients")

    if offset_minutes is not None:
        try:
            offset_minutes = int(offset_minutes)
            if offset_minutes < 0 or offset_minutes > 10080:  # max 7 giorni
                return jsonify({"msg": "offset_minutes fuori range"}), 400
        except Exception:
            return jsonify({"msg": "offset_minutes deve essere intero"}), 400

    msg = AutoMessage(
        admin_id=admin.id,
        title=title,
        content=content.strip(),
        offset_minutes=offset_minutes,
        is_active=bool(is_active),
        message_type=message_type,
        frequency=frequency,
        scheduled_time=scheduled_time,
        recipients_type=recipients_type,
        manual_recipients=manual_recipients
    )
    try:
        db.session.add(msg)
        db.session.commit()
        return jsonify(msg.to_dict()), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({"msg": str(e)}), 500


@bp.route("/<int:msg_id>", methods=["PUT"])
@jwt_required()
def update_auto_message(msg_id: int):
    """
    PUT /api/auto-messages/{id}
    Aggiorna un template esistente.
    Body: campi parziali { title?, content?, offset_minutes?, is_active? }
    """
    current_user_id = get_jwt_identity()
    admin = Admin.query.get(current_user_id)
    if not admin:
        return jsonify({"msg": "User not found"}), 404

    msg = AutoMessage.query.filter_by(id=msg_id, admin_id=admin.id).first()
    if not msg:
        return jsonify({"msg": "Message not found"}), 404

    data = request.get_json() or {}
    if "title" in data:
        t = data.get("title")
        msg.title = t if t is None or isinstance(t, str) else msg.title
    if "content" in data:
        c = data.get("content")
        if c is None or (isinstance(c, str) and c.strip()):
            msg.content = c.strip() if c else c
        else:
            return jsonify({"msg": "content non valido"}), 400
    if "offset_minutes" in data:
        val = data.get("offset_minutes")
        if val is None:
            msg.offset_minutes = None
        else:
            try:
                val = int(val)
                if val < 0 or val > 10080:
                    return jsonify({"msg": "offset_minutes fuori range"}), 400
                msg.offset_minutes = val
            except Exception:
                return jsonify({"msg": "offset_minutes deve essere intero"}), 400
    if "is_active" in data:
        msg.is_active = bool(data.get("is_active"))
    
    # Update new fields
    if "message_type" in data: msg.message_type = data.get("message_type")
    if "frequency" in data: msg.frequency = data.get("frequency")
    if "scheduled_time" in data: msg.scheduled_time = data.get("scheduled_time")
    if "recipients_type" in data: msg.recipients_type = data.get("recipients_type")
    if "manual_recipients" in data: msg.manual_recipients = data.get("manual_recipients")

    try:
        db.session.commit()
        return jsonify(msg.to_dict())
    except Exception as e:
        db.session.rollback()
        return jsonify({"msg": str(e)}), 500


@bp.route("/<int:msg_id>", methods=["DELETE"])
@jwt_required()
def delete_auto_message(msg_id: int):
    """
    DELETE /api/auto-messages/{id}
    Elimina un template di messaggio.
    """
    current_user_id = get_jwt_identity()
    admin = Admin.query.get(current_user_id)
    if not admin:
        return jsonify({"msg": "User not found"}), 404

    msg = AutoMessage.query.filter_by(id=msg_id, admin_id=admin.id).first()
    if not msg:
        return jsonify({"msg": "Message not found"}), 404

    try:
        db.session.delete(msg)
        db.session.commit()
        return jsonify({"ok": True})
    except Exception as e:
        db.session.rollback()
        return jsonify({"msg": str(e)}), 500


@bp.route("/service", methods=["PUT"])
@jwt_required()
def toggle_service():
    """
    PUT /api/auto-messages/service
    Abilita/disabilita il servizio di invio automatico per l'admin.
    Body: { enabled: boolean }
    """
    current_user_id = get_jwt_identity()
    admin = Admin.query.get(current_user_id)
    if not admin:
        return jsonify({"msg": "User not found"}), 404

    data = request.get_json() or {}
    enabled = data.get("enabled")
    if isinstance(enabled, bool) is False:
        return jsonify({"msg": "enabled deve essere booleano"}), 400

    settings = AutoMessageSettings.query.get(admin.id)
    if not settings:
        settings = AutoMessageSettings(admin_id=admin.id)
        db.session.add(settings)

    settings.service_enabled = bool(enabled)
    settings.updated_at = datetime.utcnow()
    try:
        db.session.commit()
        return jsonify(settings.to_dict())
    except Exception as e:
        db.session.rollback()
        return jsonify({"msg": str(e)}), 500


from app.services.whatsapp_service import WhatsAppService
from app.services.message_template_engine import MessageTemplateEngine
from app.models.booking import Booking

@bp.route("/test", methods=["POST"])
@jwt_required()
def send_test_message():
    """
    POST /api/auto-messages/test
    Invia un messaggio di test a un numero specificato usando il contenuto fornito.
    Usa l'ultima prenotazione disponibile per popolare le variabili o dati mock se nessuna esiste.
    """
    current_user_id = get_jwt_identity()
    admin = Admin.query.get(current_user_id)
    if not admin:
        return jsonify({"msg": "User not found"}), 404

    data = request.get_json()
    phone = data.get('phone')
    content = data.get('content')
    
    if not phone or not content:
        return jsonify({"msg": "Phone and content required"}), 400

    # Retrieve booking context early as it might be needed for button payloads or legacy rendering
    booking = Booking.query.filter_by(admin_id=admin.id).order_by(Booking.datetime.desc()).first()
    if not booking:
        # Fallback: try any booking
        booking = Booking.query.order_by(Booking.datetime.desc()).first()

    # Special case for hello_world test
    if content.strip() == "hello_world":
        result = WhatsAppService.send_hello_world(phone)
        return jsonify({"msg": "Test sent (hello_world)", "meta_response": result}), 200

    # New Logic: Generic Template Sending
    # Check if we have 'template_name' and 'parameters' in the request body
    # If so, we use the new generic sender.
    template_name = data.get('template_name')
    template_lang = data.get('template_language', 'it')
    parameters = data.get('parameters', {}) # Dictionary of { "key": "value" }
    button_actions = data.get('button_actions', {}) # Dictionary of { "0": "confirm", "1": "cancel" }
    flow_actions = data.get('flow_actions', {}) # Dictionary of { "0": { "flow_token": "...", "flow_action_data": {...} } }

    if template_name:
        # If parameters are provided, we format them for the WhatsApp API
        # The frontend sends a simple dict { "1": "Mario", "2": "10/10/2023" } or named { "nome_cliente": "Mario" }
        # We need to convert this to the component list structure.
        
        # NOTE: The current simple implementation assumes BODY parameters of type TEXT.
        # For a full implementation, we would need to know the component structure (header, body, buttons)
        # which we could get from the template definition, or we can rely on a standard format passed from frontend.
        
        # Let's assume the frontend passes a list of components ready or a simple key-value map for body params.
        # For simplicity and flexibility, let's allow the frontend to pass the 'components' list directly if it wants,
        # OR a 'body_params' list.
        
        components = data.get('components', [])
        
        # Build Body Components
        if not components and parameters:
            # ... (existing parameter logic) ...
            params_list = []
            if isinstance(parameters, list):
                 params_list = parameters
            elif isinstance(parameters, dict):
                 # Try to sort keys numerically if possible
                 try:
                     sorted_keys = sorted(parameters.keys(), key=lambda k: int(k) if k.isdigit() else k)
                     for k in sorted_keys:
                         params_list.append(parameters[k])
                 except:
                     params_list = list(parameters.values())
            
            # Use "parameter_name" if the key is descriptive (not numeric), otherwise just "text"
            body_params_objects = []
            
            if isinstance(parameters, dict):
                is_named = any(not k.isdigit() for k in parameters.keys())
                
                if is_named:
                    for key, val in parameters.items():
                        body_params_objects.append({
                            "type": "text", 
                            "parameter_name": key, 
                            "text": str(val)
                        })
                else:
                    for p in params_list:
                        body_params_objects.append({"type": "text", "text": str(p)})
            else:
                 for p in params_list:
                    body_params_objects.append({"type": "text", "text": str(p)})
            
            components.append({
                "type": "body",
                "parameters": body_params_objects
            })

        # Build Button Components (for payloads)
        if button_actions or flow_actions:
             # We need a booking ID context. 
             # We use the latest booking found earlier (booking variable).
             if booking:
                 # Handle Quick Reply Buttons
                 for index_str, action in button_actions.items():
                     if not action: continue
                     
                     payload_val = f"{action}_{booking.id}"
                     
                     components.append({
                        "type": "button",
                        "sub_type": "quick_reply",
                        "index": str(index_str),
                        "parameters": [
                            {"type": "payload", "payload": payload_val}
                        ]
                     })
                 
                 # Handle Flow Buttons
                 for index_str, action_data in flow_actions.items():
                     if not action_data: continue
                     
                     # action_data expected to be { "flow_token": "...", "flow_action_data": {...} }
                     flow_token = action_data.get("flow_token", "unused_token")
                     flow_action_data = action_data.get("flow_action_data", {})
                     
                     # Add booking_id to flow_action_data if not present, useful for context
                     if "booking_id" not in flow_action_data:
                         flow_action_data["booking_id"] = str(booking.id)

                     components.append({
                        "type": "button",
                        "sub_type": "flow",
                        "index": str(index_str),
                        "parameters": [
                            {
                                "type": "action",
                                "action": {
                                    "flow_token": flow_token,
                                    "flow_action_data": flow_action_data
                                }
                            }
                        ]
                     })

        result = WhatsAppService.send_generic_template(phone, template_name, template_lang, components)
        if "error" in result:
             return jsonify({"msg": "Failed to send generic template", "meta_response": result}), 500
        return jsonify({"msg": "Template sent", "meta_response": result}), 200

    # Legacy/Fallback: Use Booking Context (existing logic)
    
    # If absolutely no booking exists, we can't easily render the template with the engine
    # unless we create a mock object.
    if not booking:
        return jsonify({"msg": "Nessuna prenotazione trovata nel sistema per generare l'anteprima. Crea prima una prenotazione."}), 400

    try:
        # Special case for hello_world test
        if content.strip() == "hello_world":
            result = WhatsAppService.send_hello_world(phone)
            return jsonify({"msg": "Test sent (hello_world)", "meta_response": result}), 200

        # Render message
        engine = MessageTemplateEngine()
        rendered_body = engine.render(content, booking)
        
        # Send
        # We ignore custom content for the actual send to strictly enforce template usage
        result = WhatsAppService.send_template_reminder(booking)
        
        # If result is a dict (our new implementation) and has 'messages' key, it's likely success
        if isinstance(result, dict) and 'messages' in result:
             return jsonify({"msg": "Test sent", "meta_response": result, "rendered": rendered_body})
        
        # If result is False (legacy or error caught inside service but not re-raised)
        if result is False:
             return jsonify({"msg": "Failed to send to WhatsApp API (check server logs)"}), 500
             
        # If result is an error dict
        return jsonify({"msg": "Failed to send", "meta_response": result}), 500

    except Exception as e:
        return jsonify({"msg": str(e)}), 500


@bp.route("/templates", methods=["GET"])
@jwt_required()
def get_whatsapp_templates():
    """
    GET /api/auto-messages/templates
    Recupera la lista dei template WhatsApp approvati dall'account Business.
    """
    try:
        result = WhatsAppService.get_templates()
        if "error" in result:
            return jsonify(result), 500
        return jsonify(result)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@bp.route("/templates/clone", methods=["POST"])
@jwt_required()
def clone_whatsapp_templates():
    """
    POST /api/auto-messages/templates/clone
    Clona i template dal WABA principale al WABA dell'utente corrente.
    Genera esempi realistici per le variabili.
    Body: { target_waba_id: string, access_token: string }
    """
    data = request.get_json() or {}
    target_waba_id = data.get("target_waba_id")
    target_access_token = data.get("access_token")
    if not target_waba_id or not target_access_token:
        return jsonify({"error": "target_waba_id e access_token sono obbligatori"}), 400
    try:
        import os
        import requests
        import json
        master_waba_id = os.environ.get('WHATSAPP_BUSINESS_ACCOUNT_ID')
        master_token = os.environ.get('WHATSAPP_ACCESS_TOKEN')
        if not master_waba_id or not master_token:
            return jsonify({"error": "Credenziali master WhatsApp non configurate nel backend"}), 500
        master_url = f"https://graph.facebook.com/v22.0/{master_waba_id}/message_templates?limit=100"
        res = requests.get(master_url, headers={"Authorization": f"Bearer {master_token}"})
        if res.status_code != 200:
            return jsonify({"error": f"Errore lettura master template: {res.text}"}), 500
        master_templates = res.json().get('data', [])
        target_existing_url = f"https://graph.facebook.com/v22.0/{target_waba_id}/message_templates?limit=100"
        res_target = requests.get(target_existing_url, headers={"Authorization": f"Bearer {target_access_token}"})
        target_templates = res_target.json().get('data', []) if res_target.status_code == 200 else []
        existing_map = {}
        for tt in target_templates:
            key = f"{tt['name']}_{tt['language']}"
            existing_map[key] = tt['id']
        results = {"success": [], "errors": []}
        target_headers = {"Authorization": f"Bearer {target_access_token}", "Content-Type": "application/json"}
        def get_realistic_example(param_name):
            name_lower = (param_name or "").lower()
            if "data" in name_lower or "date" in name_lower:
                return "28/10/2026"
            if "ora" in name_lower or "time" in name_lower:
                return "18:00"
            if "serviz" in name_lower or "service" in name_lower:
                return "Toelettatura completa"
            if "animale" in name_lower or "pet" in name_lower:
                return "Fido"
            if "cliente" in name_lower or "nome" in name_lower or "name" in name_lower:
                return "Mario Rossi"
            if "prezzo" in name_lower or "costo" in name_lower or "price" in name_lower or "amount" in name_lower:
                return "49,90 €"
            if "telefono" in name_lower or "phone" in name_lower:
                return "+393331234567"
            if "indirizzo" in name_lower or "address" in name_lower:
                return "Via Roma 1, Milano"
            if "codice" in name_lower or "code" in name_lower:
                return "ABC1234"
            if "quantita" in name_lower or "qty" in name_lower or "count" in name_lower or "numero" in name_lower:
                return "2"
            if "conferma" in name_lower or "confirm" in name_lower or "boolean" in name_lower:
                return "Sì"
            return "Valore"
        def clone_flow_to_target(flow_id: str) -> str:
            if not flow_id:
                return ""
            create_url = f"https://graph.facebook.com/v22.0/{target_waba_id}/flows"
            body = {"clone_flow_id": str(flow_id)}
            create_res = requests.post(create_url, headers={"Authorization": f"Bearer {target_access_token}", "Content-Type": "application/json"}, json=body)
            if create_res.status_code in [200, 201]:
                try:
                    new_id = create_res.json().get("id")
                    return str(new_id) if new_id else ""
                except Exception:
                    return ""
            create_res2 = requests.post(create_url, headers={"Authorization": f"Bearer {master_token}", "Content-Type": "application/json"}, json=body)
            if create_res2.status_code in [200, 201]:
                try:
                    new_id = create_res2.json().get("id")
                    return str(new_id) if new_id else ""
                except Exception:
                    return ""
            return ""
        for tpl in master_templates:
            if tpl.get("status") not in ["APPROVED", "PENDING", "REJECTED"]:
                continue
            payload = {
                "name": tpl.get("name"),
                "language": tpl.get("language"),
                "category": tpl.get("category"),
                "components": json.loads(json.dumps(tpl.get("components", [])))
            }
            if "parameter_format" in tpl:
                payload["parameter_format"] = tpl["parameter_format"]
            for comp in payload["components"]:
                if "id" in comp:
                    del comp["id"]
                if comp.get("type") == "BUTTONS":
                    new_buttons = []
                    for btn in comp.get("buttons", []):
                        btn = {k: v for k, v in btn.items() if k != "id"}
                        if btn.get("type") == "URL" and "example" not in btn:
                            btn["example"] = ["https://groom.me/link/ABC123"]
                        if btn.get("type") == "FLOW":
                            source_flow_id = str(btn.get("flow_id") or "")
                            new_flow_id = clone_flow_to_target(source_flow_id)
                            if new_flow_id:
                                btn["flow_id"] = int(new_flow_id) if new_flow_id.isdigit() else new_flow_id
                                new_buttons.append(btn)
                            else:
                                continue
                        else:
                            new_buttons.append(btn)
                    comp["buttons"] = new_buttons
                    if not comp["buttons"]:
                        continue
                if comp.get("type") in ["BODY", "HEADER"]:
                    text = comp.get("text", "") or ""
                    if "example" in comp:
                        ex = comp["example"]
                        if "body_text_named_params" in ex:
                            for p in ex["body_text_named_params"]:
                                p["example"] = get_realistic_example(p.get("param_name", ""))
                        elif "header_text_named_params" in ex:
                            for p in ex["header_text_named_params"]:
                                p["example"] = get_realistic_example(p.get("param_name", ""))
                        elif "body_text" in ex and isinstance(ex["body_text"], list):
                            import re
                            matches = re.findall(r'\{\{(\d+)\}\}', text)
                            num_vars = len(set(matches))
                            example_list = []
                            for i in range(num_vars):
                                if i == 0: example_list.append("Mario")
                                elif i == 1: example_list.append("28/10/2026")
                                elif i == 2: example_list.append("15:30")
                                elif i == 3: example_list.append("Toelettatura")
                                else: example_list.append("Dettaglio")
                            comp["example"]["body_text"] = [example_list]
                    else:
                        import re
                        if payload.get("parameter_format") == "NAMED":
                            matches = re.findall(r'\{\{([a-zA-Z0-9_]+)\}\}', text)
                            if matches:
                                comp["example"] = {"body_text_named_params": []}
                                for m in set(matches):
                                    comp["example"]["body_text_named_params"].append({"param_name": m, "example": get_realistic_example(m)})
                        else:
                            matches = re.findall(r'\{\{(\d+)\}\}', text)
                            if matches:
                                num_vars = len(set(matches))
                                example_list = []
                                for i in range(num_vars):
                                    if i == 0: example_list.append("Mario")
                                    elif i == 1: example_list.append("28/10/2026")
                                    elif i == 2: example_list.append("15:30")
                                    elif i == 3: example_list.append("Toelettatura")
                                    else: example_list.append("Dettaglio")
                                comp["example"] = {"body_text": [example_list]}
            tpl_key = f"{tpl.get('name')}_{tpl.get('language')}"
            create_url = f"https://graph.facebook.com/v22.0/{target_waba_id}/message_templates"
            if tpl_key in existing_map:
                del_url = f"https://graph.facebook.com/v22.0/{target_waba_id}/message_templates?name={tpl.get('name')}"
                requests.delete(del_url, headers=target_headers)
            post_res = requests.post(create_url, headers=target_headers, json=payload)
            if post_res.status_code in [200, 201]:
                results["success"].append(tpl.get("name"))
            else:
                results["errors"].append({"name": tpl.get("name"), "error": post_res.text})
        return jsonify(results)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@bp.route("/counters", methods=["GET"])
@jwt_required()
def get_counters():
    """
    GET /api/auto-messages/counters
    Restituisce la quota totale e il numero di invii effettuati nel mese corrente.
    Response: { quotaTotal: number, sentCount: number }
    """
    try:
        print("DEBUG: Hitting /counters endpoint")
        current_user_id = get_jwt_identity()
        admin = Admin.query.get(current_user_id)
        if not admin:
            return jsonify({"msg": "User not found"}), 404

        settings = AutoMessageSettings.query.get(admin.id)
        if not settings:
            settings = AutoMessageSettings(admin_id=admin.id, service_enabled=True, quota_total=50)
            db.session.add(settings)
            db.session.commit()

        today = date.today()
        # Calculate start of month safely
        start_of_month = datetime(today.year, today.month, 1)
        
        # Check if AutoMessageSend has sent_at column (it should based on previous context)
        try:
            sent_count = AutoMessageSend.query.filter(
                AutoMessageSend.admin_id == admin.id,
                AutoMessageSend.status == 'sent',
                AutoMessageSend.sent_at >= start_of_month
            ).count()
        except Exception as e:
            print(f"Error counting messages: {e}")
            sent_count = 0

        return jsonify({
            "quotaTotal": int(settings.quota_total),
            "sentCount": int(sent_count)
        })
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


@bp.route("/rules", methods=["GET"])
@jwt_required()
def get_automation_rules():
    """
    GET /api/auto-messages/rules
    Get all automation rules for the current admin.
    """
    try:
        print("DEBUG: Hitting /rules endpoint")
        current_user_id = get_jwt_identity()
        rules = AutomationRule.query.filter_by(admin_id=current_user_id).all()
        return jsonify([r.to_dict() for r in rules]), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@bp.route("/rules", methods=["POST"])
@jwt_required()
def create_automation_rule():
    """
    POST /api/auto-messages/rules
    Create or update an automation rule.
    """
    current_user_id = get_jwt_identity()
    data = request.get_json()
    
    trigger_type = data.get('trigger_type')
    template_name = data.get('template_name')
    channel = data.get('channel', 'whatsapp')
    trigger_config = data.get('trigger_config', {}) # e.g. { "offset_minutes": 60 }
    
    if not trigger_type or not template_name:
        return jsonify({"msg": "Trigger type and template name required"}), 400
        
    import json
    
    # Check if rule already exists for this trigger
    # NOTE: If we want multiple reminders, we should query by ID or allow duplicates for 'booking_reminder'.
    # But for simplicity, let's keep one rule per trigger type for now, unless it's 'booking_reminder'.
    # If it is 'booking_reminder', we might want to create a NEW rule every time instead of updating.
    
    # Current UI logic implies "Update existing or Create new". 
    # If the user wants multiple reminders, they should be able to Add a new rule.
    # The frontend currently sends POST to create.
    
    # Logic update:
    # If 'id' is provided in body (or PUT used), update.
    # If POST, create new.
    # BUT, to maintain backward compat with my recent change where I enforced uniqueness:
    # I should relax uniqueness for 'booking_reminder'.
    
    # For now, let's modify the query.
    rule = None
    rule_id = data.get('id')
    
    if rule_id:
        rule = AutomationRule.query.filter_by(id=rule_id, admin_id=current_user_id).first()
        if not rule:
            return jsonify({"msg": "Rule not found"}), 404
    elif trigger_type not in ['booking_reminder', 'batch_reminder']:
        rule = AutomationRule.query.filter_by(admin_id=current_user_id, trigger_type=trigger_type).first()
    
    if rule:
        # Update existing
        rule.template_name = template_name
        rule.channel = channel
        rule.is_active = data.get('is_active', True)
        rule.trigger_config = json.dumps(trigger_config) if trigger_config is not None else None
        rule.trigger_type = trigger_type
    else:
        # Create new
        rule = AutomationRule(
            admin_id=current_user_id,
            trigger_type=trigger_type,
            template_name=template_name,
            channel=channel,
            trigger_config=json.dumps(trigger_config) if trigger_config else None,
            is_active=data.get('is_active', True)
        )
        db.session.add(rule)
        
    db.session.commit()
    return jsonify(rule.to_dict()), 200

@bp.route("/rules/<int:id>", methods=["DELETE"])
@jwt_required()
def delete_automation_rule(id):
    """
    DELETE /api/auto-messages/rules/<id>
    Delete an automation rule.
    """
    current_user_id = get_jwt_identity()
    rule = AutomationRule.query.filter_by(id=id, admin_id=current_user_id).first()
    if not rule:
        return jsonify({"msg": "Rule not found"}), 404
        
    db.session.delete(rule)
    db.session.commit()
    return jsonify({"msg": "Rule deleted"}), 200

@bp.route("/queue", methods=["GET"])
@jwt_required()
def get_message_queue():
    """
    GET /api/auto-messages/queue
    Restituisce i messaggi in coda per l'admin autenticato.
    """
    current_user_id = get_jwt_identity()
    status = request.args.get('status', 'pending')
    
    query = AutoMessageSend.query.filter_by(admin_id=current_user_id)
    if status:
        query = query.filter_by(status=status)
        
    messages = query.order_by(AutoMessageSend.scheduled_at.asc()).all()
    return jsonify([m.to_dict() for m in messages]), 200

@bp.route("/queue/<int:id>", methods=["DELETE"])
@jwt_required()
def delete_queued_message(id):
    """
    DELETE /api/auto-messages/queue/<id>
    Elimina un messaggio in coda.
    """
    current_user_id = get_jwt_identity()
    msg = AutoMessageSend.query.filter_by(id=id, admin_id=current_user_id).first()
    if not msg:
        return jsonify({"msg": "Message not found"}), 404
        
    db.session.delete(msg)
    db.session.commit()
    return jsonify({"msg": "Message deleted"}), 200

@bp.route("/queue/<int:id>", methods=["PUT"])
@jwt_required()
def update_queued_message(id):
    """
    PUT /api/auto-messages/queue/<id>
    Modifica un messaggio in coda (es. orario di invio).
    """
    current_user_id = get_jwt_identity()
    msg = AutoMessageSend.query.filter_by(id=id, admin_id=current_user_id).first()
    if not msg:
        return jsonify({"msg": "Message not found"}), 404
        
    data = request.get_json() or {}
    
    if 'scheduled_at' in data:
        try:
            from datetime import datetime
            msg.scheduled_at = datetime.fromisoformat(data['scheduled_at'].replace('Z', '+00:00')).replace(tzinfo=None)
        except ValueError:
            return jsonify({"msg": "Invalid date format"}), 400
            
    db.session.commit()
    return jsonify(msg.to_dict()), 200

@bp.route("/dashboard-bookings", methods=["GET"])
@jwt_required()
def get_dashboard_bookings():
    """
    GET /api/auto-messages/dashboard-bookings
    Restituisce le prenotazioni attive con i relativi messaggi in coda/inviati,
    per popolare la dashboard di gestione messaggi.
    """
    try:
        current_user_id = get_jwt_identity()
        
        # Filtri opzionali
        status_filter = request.args.get('status') # status prenotazione
        date_filter = request.args.get('date') # data prenotazione (YYYY-MM-DD)
        msg_status_filter = request.args.get('msg_status') # status messaggio
        
        from app.models.booking import Booking
        
        # Query prenotazioni (prendiamo quelle future o recenti)
        query = Booking.query.filter_by(admin_id=current_user_id)
        
        if status_filter:
            if status_filter in ['attesa', 'pending']:
                query = query.filter(Booking.status.in_(['attesa', 'pending', 'In Attesa']))
            else:
                query = query.filter_by(status=status_filter)
        else:
            # Di default escludiamo cancellate/rifiutate se vogliamo solo "attive"
            query = query.filter(Booking.status.in_(['attesa', 'confirmed', 'pending', 'In Attesa']))
            
        if date_filter:
            try:
                target_date = datetime.strptime(date_filter, '%Y-%m-%d').date()
                # bookings for this specific date
                from sqlalchemy import cast, Date
                query = query.filter(cast(Booking.datetime, Date) == target_date)
            except ValueError:
                pass
                
        # Ordina per data crescente
        bookings = query.order_by(Booking.datetime.asc()).limit(200).all()
        
        result = []
        for b in bookings:
            # Prendi i messaggi associati a questa prenotazione
            msgs_query = AutoMessageSend.query.filter_by(booking_id=b.id)
            if msg_status_filter:
                msgs_query = msgs_query.filter_by(status=msg_status_filter)
                
            messages = msgs_query.all()
            
            # Se c'è un filtro msg_status e questa prenotazione non ha messaggi con quello stato, skippa
            if msg_status_filter and not messages:
                continue
                
            customer_name = "Sconosciuto"
            customer_phone = ""
            if b.customer:
                customer_name = b.customer.name.strip() if b.customer.name else "Sconosciuto"
                customer_phone = b.customer.phone
                
            result.append({
                "booking_id": b.id,
                "customer_name": customer_name,
                "customer_phone": customer_phone,
                "datetime": b.datetime.isoformat() if b.datetime else None,
                "status": b.status,
                "messages": [m.to_dict() for m in messages]
            })
            
        return jsonify(result), 200
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@bp.route("/trigger-batch-reminder", methods=["POST"])
@jwt_required()
def trigger_batch_reminder():
    """
    POST /api/auto-messages/trigger-batch-reminder
    Esegue il batch manuale dei reminder per una data specifica.
    Seleziona le prenotazioni del giorno specificato e del giorno successivo.
    """
    current_user_id = get_jwt_identity()
    data = request.get_json() or {}
    
    from datetime import timedelta
    from flask import current_app
    import pytz

    # Data di riferimento (default: oggi)
    date_str = data.get('date')
    if date_str:
        try:
            ref_date = datetime.strptime(date_str, '%Y-%m-%d').date()
        except ValueError:
            return jsonify({"error": "Formato data non valido. Usa YYYY-MM-DD"}), 400
    else:
        # Use Rome time for default 'today'
        rome_tz = pytz.timezone('Europe/Rome')
        ref_date = datetime.now(rome_tz).date()
        
    next_day = ref_date + timedelta(days=1)
    
    # Use Europe/Rome timezone for date calculation to match scheduler
    rome_tz = pytz.timezone('Europe/Rome')
    
    # Start of today (Rome)
    start_dt_rome = datetime.combine(ref_date, datetime.min.time())
    start_dt_rome = rome_tz.localize(start_dt_rome)
    # Convert to UTC for DB query
    start_dt_utc = start_dt_rome.astimezone(pytz.utc).replace(tzinfo=None)
    
    # End of next day (Rome)
    end_dt_rome = datetime.combine(next_day, datetime.max.time())
    end_dt_rome = rome_tz.localize(end_dt_rome)
    # Convert to UTC for DB query
    end_dt_utc = end_dt_rome.astimezone(pytz.utc).replace(tzinfo=None)
    
    from app.models.booking import Booking
    from app.services.whatsapp_service import WhatsAppService
    
    # 1. Trova le prenotazioni
    # Status: attesa, pending, In Attesa
    bookings = Booking.query.filter(
        Booking.admin_id == current_user_id,
        Booking.datetime >= start_dt_utc,
        Booking.datetime <= end_dt_utc,
        Booking.status.in_(['attesa', 'pending', 'In Attesa'])
    ).order_by(Booking.datetime.asc()).all()
    
    results = {
        "total_found": len(bookings),
        "processed": 0,
        "success": 0,
        "failed": 0,
        "details": []
    }
    
    current_app.logger.info(f"[Batch Reminder] Avvio batch manuale per {date_str}. Trovate {len(bookings)} prenotazioni.")
    
    for booking in bookings:
        try:
            # 2. Invia messaggio (usa il template booking_reminder_flow o booking_reminder)
            # Verifichiamo se esiste già un messaggio in coda per oggi/domani?
            # Per semplicità, proviamo a inviare direttamente usando WhatsAppService.send_template_reminder
            # che è quello che fa process_single_message sotto il cofano.
            # O meglio, simuliamo la creazione e l'invio per avere traccia in AutoMessageSend?
            # Il requisito dice: "Loggare l'invio... e Aggiornare lo stato"
            
            # Usiamo send_template_reminder che gestisce la logica del template
            # Forziamo il template 'booking_reminder_flow' come richiesto se disponibile, o fallback
            # Ma il sistema dovrebbe usare la regola configurata.
            
            # Recuperiamo il template name dalla configurazione o usiamo quello di default
            template_name = WhatsAppService._get_template_for_trigger(booking.admin_id, 'booking_reminder')
            if not template_name:
                template_name = 'booking_reminder_flow' # Default fallback
            
            # Determina lingua
            lang = 'it'
            if template_name == 'booking_reminder_flow':
                lang = 'en'
                
            # Invio effettivo
            res = WhatsAppService.send_template_reminder(booking, template_name=template_name, language_code=lang)
            
            success = False
            error_msg = None
            
            if isinstance(res, dict) and 'messages' in res:
                success = True
            elif res is True:
                success = True
            else:
                success = False
                error_msg = str(res)
                
            # 3. Log e Aggiornamento Stato
            if success:
                results["success"] += 1
                # Aggiorna stato prenotazione a "reminder_sent" come richiesto
                booking.status = 'reminder_sent'
                
                # Commit immediately for safety
                try:
                    db.session.commit()
                except Exception as commit_err:
                    current_app.logger.error(f"[Batch Reminder] Commit failed for booking {booking.id}: {commit_err}")
                    db.session.rollback()
                    results["success"] -= 1
                    results["failed"] += 1
                    error_msg = f"Message sent but DB commit failed: {commit_err}"
                    
            else:
                results["failed"] += 1
                
            results["processed"] += 1
            results["details"].append({
                "booking_id": booking.id,
                "customer": booking.customer.name if booking.customer else "N/A",
                "status": "success" if (success and not error_msg) else "failed",
                "error": error_msg
            })
            
        except Exception as e:
            current_app.logger.error(f"[Batch Reminder] Errore processando booking {booking.id}: {e}")
            db.session.rollback() # Rollback per questo booking
            results["failed"] += 1
            results["details"].append({
                "booking_id": booking.id,
                "status": "error",
                "error": str(e)
            })
            
    # Final check commit (optional, but harmless)
    # db.session.commit()
    
    # Log to SchedulerLog for visibility
    try:
        from app.models.scheduler_log import SchedulerLog
        import json
        
        # Simplified details
        simple_res = {
            "total_found": results["total_found"],
            "success": results["success"],
            "failed": results["failed"]
        }
        
        log_entry = SchedulerLog(
            run_date=ref_date,
            status='success' if results["failed"] == 0 else 'warning',
            started_at=start_dt_utc, # Approximate
            completed_at=datetime.utcnow(),
            bookings_processed=results["processed"],
            bookings_errors=results["failed"],
            details=json.dumps(simple_res),
            trigger_type='manual'
        )
        db.session.add(log_entry)
        db.session.commit()
    except Exception as log_err:
        current_app.logger.error(f"Failed to save manual batch log: {log_err}")
        # Don't fail the request just because logging failed
        
    return jsonify(results), 200

@bp.route("/system-metrics", methods=["GET"])
@jwt_required()
def get_system_metrics():
    """
    GET /api/auto-messages/system-metrics
    Restituisce metriche per la dashboard (es. code size, ultimi log).
    """
    current_user_id = get_jwt_identity()
    
    pending_count = AutoMessageSend.query.filter_by(admin_id=current_user_id, status='pending').count()
    failed_count = AutoMessageSend.query.filter_by(admin_id=current_user_id, status='failed').count()
    sent_count = AutoMessageSend.query.filter_by(admin_id=current_user_id, status='sent').count()
    
    # Ultimi run dei batch (dalle rules)
    rules = AutomationRule.query.filter_by(admin_id=current_user_id).all()
    rules_metrics = []
    
    # Get recent scheduler logs
    from app.models.scheduler_log import SchedulerLog
    recent_logs = SchedulerLog.query.order_by(SchedulerLog.started_at.desc()).limit(5).all()
    logs_data = []
    for log in recent_logs:
        logs_data.append({
            "run_date": log.run_date.isoformat(),
            "status": log.status,
            "processed": log.bookings_processed,
            "errors": log.bookings_errors,
            "trigger_type": log.trigger_type,
            "completed_at": log.completed_at.isoformat() if log.completed_at else None
        })

    for r in rules:
        rules_metrics.append({
            "rule_id": r.id,
            "trigger_type": r.trigger_type,
            "last_run_at": r.last_run_at.isoformat() if r.last_run_at else None,
            "is_active": r.is_active
        })
        
    return jsonify({
        "pending_count": pending_count,
        "failed_count": failed_count,
        "sent_count": sent_count,
        "rules_metrics": rules_metrics,
        "scheduler_logs": logs_data,
        "timestamp": datetime.utcnow().isoformat()
    }), 200
