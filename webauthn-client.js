/**
 * WebAuthn Client Utility Engine
 * 
 * คลาสนี้จัดการการแปลงข้อมูลระหว่าง ArrayBuffer (ที่เบราว์เซอร์ใช้ใน WebAuthn API) 
 * และ Base64URL (ที่ระบุใน JSON สำหรับรับส่งกับ Backend)
 */

/**
 * แปลง ArrayBuffer หรือ Uint8Array เป็น Base64URL String
 * @param {ArrayBuffer|Uint8Array} buffer 
 * @returns {string} Base64URL encoded string
 */
export function bufferToBase64URL(buffer) {
    if (!buffer) return null;
    
    // แปลงเป็น Uint8Array หากส่งเข้ามาเป็น ArrayBuffer
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    
    // แปลงเป็น Base64 แบบดั้งเดิม
    const base64 = btoa(binary);
    
    // แปลงต่อเป็น Base64URL ตามมาตรฐาน RFC 4648
    return base64
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=/g, '');
}

/**
 * แปลง Base64URL String กลับเป็น ArrayBuffer
 * @param {string} base64url 
 * @returns {ArrayBuffer} 
 */
export function base64URLToBuffer(base64url) {
    if (!base64url) return null;
    
    // แปลง Base64URL กลับเป็น Base64 แบบดั้งเดิม
    let base64 = base64url
        .replace(/-/g, '+')
        .replace(/_/g, '/');
        
    // เติม Padding (=) ให้ได้ความยาวที่หารด้วย 4 ลงตัว
    while (base64.length % 4) {
        base64 += '=';
    }
    
    // แปลง Base64 เป็น Binary String
    const binary = atob(base64);
    
    // เขียนลงใน Uint8Array และดึง Buffer ออกมา
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    
    return bytes.buffer;
}

/**
 * เตรียม Option ที่ได้รับมาจาก Backend สำหรับใช้ใน navigator.credentials.create (Registration)
 * โดยจะแปลงฟิลด์ที่เป็น Base64URL string ให้เป็น ArrayBuffer ตามที่เบราว์เซอร์ต้องการ
 * 
 * @param {Object} options 
 * @returns {Object} PublicKeyCredentialCreationOptions
 */
export function prepareRegistrationOptions(options) {
    const prepared = { ...options };
    
    // 1. แปลง Challenge
    if (typeof prepared.challenge === 'string') {
        prepared.challenge = base64URLToBuffer(prepared.challenge);
    }
    
    // 2. แปลง User ID
    if (prepared.user && typeof prepared.user.id === 'string') {
        prepared.user.id = base64URLToBuffer(prepared.user.id);
    }
    
    // 3. แปลงรายการ excludeCredentials (ถ้ามี)
    if (prepared.excludeCredentials) {
        prepared.excludeCredentials = prepared.excludeCredentials.map(cred => ({
            ...cred,
            id: base64URLToBuffer(cred.id)
        }));
    }
    
    return prepared;
}

/**
 * แปลงวัตถุ Credential ที่ได้จาก navigator.credentials.create (Registration)
 * ให้เป็น JSON Object ที่พร้อมส่งไปยัง Backend (แปลง ArrayBuffer ทุกตัวเป็น Base64URL)
 * 
 * @param {PublicKeyCredential} credential 
 * @returns {Object} Serialized registration credential
 */
export function serializeRegistrationCredential(credential) {
    const response = credential.response;
    
    // ดึงค่า Public Key และ Algorithm หากเบราว์เซอร์รองรับ (WebAuthn L3 / L2 modern)
    let publicKeyBase64URL = null;
    let algorithm = -7; // Default ES256
    let transports = [];

    if (typeof response.getPublicKey === 'function') {
        publicKeyBase64URL = bufferToBase64URL(response.getPublicKey());
    }
    if (typeof response.getPublicKeyAlgorithm === 'function') {
        algorithm = response.getPublicKeyAlgorithm();
    }
    if (typeof response.getTransports === 'function') {
        transports = response.getTransports();
    }

    return {
        id: credential.id,
        rawId: bufferToBase64URL(credential.rawId),
        type: credential.type,
        response: {
            clientDataJSON: bufferToBase64URL(response.clientDataJSON),
            attestationObject: bufferToBase64URL(response.attestationObject),
            publicKey: publicKeyBase64URL,
            algorithm: algorithm,
            transports: transports
        }
    };
}

/**
 * เตรียม Option ที่ได้รับมาจาก Backend สำหรับใช้ใน navigator.credentials.get (Authentication)
 * โดยจะแปลงฟิลด์ที่เป็น Base64URL string ให้เป็น ArrayBuffer
 * 
 * @param {Object} options 
 * @returns {Object} PublicKeyCredentialRequestOptions
 */
export function prepareAuthenticationOptions(options) {
    const prepared = { ...options };
    
    // 1. แปลง Challenge
    if (typeof prepared.challenge === 'string') {
        prepared.challenge = base64URLToBuffer(prepared.challenge);
    }
    
    // 2. แปลงรายการ allowCredentials
    if (prepared.allowCredentials) {
        prepared.allowCredentials = prepared.allowCredentials.map(cred => ({
            ...cred,
            id: base64URLToBuffer(cred.id)
        }));
    }
    
    return prepared;
}

/**
 * แปลงวัตถุ Assertion ที่ได้จาก navigator.credentials.get (Authentication)
 * ให้เป็น JSON Object ที่พร้อมส่งไปยัง Backend
 * 
 * @param {PublicKeyCredential} credential 
 * @returns {Object} Serialized authentication credential
 */
export function serializeAuthenticationCredential(credential) {
    const response = credential.response;
    
    return {
        id: credential.id,
        rawId: bufferToBase64URL(credential.rawId),
        type: credential.type,
        response: {
            clientDataJSON: bufferToBase64URL(response.clientDataJSON),
            authenticatorData: bufferToBase64URL(response.authenticatorData),
            signature: bufferToBase64URL(response.signature),
            userHandle: response.userHandle ? bufferToBase64URL(response.userHandle) : null
        }
    };
}
