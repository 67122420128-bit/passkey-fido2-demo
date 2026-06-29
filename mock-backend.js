/**
 * Mock Backend Service
 * 
 * จำลองการทำงานฝั่งเซิร์ฟเวอร์ (Relying Party) โดยใช้ LocalStorage เป็นฐานข้อมูลผู้ใช้ 
 * และ sessionStorage ในการเก็บข้อมูล Challenge ชั่วคราวสำหรับการลงทะเบียนและเข้าสู่ระบบ
 */

import { bufferToBase64URL } from './webauthn-client.js';

const STORAGE_KEY = 'fido2_mock_users';

/**
 * ดึงข้อมูลผู้ใช้งานทั้งหมดจาก LocalStorage
 * @returns {Object} 
 */
function loadUsers() {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : {};
}

/**
 * บันทึกข้อมูลผู้ใช้งานทั้งหมดลงใน LocalStorage
 * @param {Object} users 
 */
function saveUsers(users) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(users));
}

/**
 * ยูทิลิตี้ถอดรหัส Base64URL เป็น String ธรรมดา (สำหรับ ClientDataJSON)
 * @param {string} base64url 
 * @returns {string} UTF-8 String
 */
function decodeBase64URL(base64url) {
    let base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) {
        base64 += '=';
    }
    return atob(base64);
}

/**
 * =========================================================================
 * REGISTRATION FLOW (กระบวนการลงทะเบียน)
 * =========================================================================
 */

/**
 * 1. สร้าง Option สำหรับผู้ใช้งานเพื่อลงทะเบียนตัวอุปกรณ์ยืนยันตัวตน
 * 
 * @param {string} username 
 * @param {string} firstName 
 * @param {string} lastName 
 * @param {string} phoneNumber 
 * @returns {Object} Option สำหรับส่งให้เบราว์เซอร์นำไปรัน WebAuthn API
 */
export function generateRegistrationOptions(username, firstName, lastName, phoneNumber) {
    if (!username || !firstName || !lastName || !phoneNumber) {
        throw new Error('กรุณากรอกข้อมูลให้ครบถ้วนทุกฟิลด์');
    }

    const users = loadUsers();
    
    // ตรวจสอบว่ามี username นี้ลงทะเบียนไว้ก่อนหรือไม่
    if (users[username]) {
        throw new Error(`Username "${username}" ถูกใช้งานไปแล้วในระบบ`);
    }

    // สร้างข้อมูลท้าทาย (Challenge) ขนาด 32 bytes แบบสุ่ม
    const challengeBuffer = crypto.getRandomValues(new Uint8Array(32));
    const challenge = bufferToBase64URL(challengeBuffer);

    // สร้าง User ID แบบสุ่มขนาด 16 bytes
    const userIdBuffer = crypto.getRandomValues(new Uint8Array(16));
    const userId = bufferToBase64URL(userIdBuffer);

    // เก็บข้อมูลลงทะเบียนชั่วคราวลงใน sessionStorage (เสมือน Session ของ Server)
    const sessionData = {
        challenge,
        userId,
        username,
        firstName,
        lastName,
        phoneNumber,
        type: 'registration',
        createdAt: Date.now()
    };
    
    sessionStorage.setItem(`fido2_reg_challenge_${username}`, JSON.stringify(sessionData));

    console.log(`[Mock Backend] ออกข้อกำหนดท้าทายสำหรับ Register (User: ${username}):`, sessionData);

    return {
        challenge,
        rp: {
            name: "FIDO2 Passwordless Demo Site",
            id: window.location.hostname // RP ID ต้องเป็น hostname เสมอ
        },
        user: {
            id: userId,
            name: username,
            displayName: `${firstName} ${lastName}`
        },
        pubKeyCredParams: [
            { type: "public-key", alg: -7 },   // ES256 (ECDSA using P-256 and SHA-256) - แนะนำมากที่สุด
            { type: "public-key", alg: -257 }  // RS256 (RSASSA-PKCS1-v1_5 using SHA-256) - เพื่อการสำรอง
        ],
        timeout: 60000,
        attestation: "none",
        authenticatorSelection: {
            // ไม่บังคับ authenticatorAttachment เพื่อให้สามารถทดสอบได้ทั้ง TouchID/FaceID (Platform) และ USB YubiKey (Cross-platform)
            userVerification: "preferred"
        }
    };
}

/**
 * 2. ตรวจสอบข้อมูลการลงทะเบียนและบันทึกผู้ใช้รายใหม่ลงฐานข้อมูลจำลอง (LocalStorage)
 * 
 * @param {string} username 
 * @param {Object} credential ข้อมูลการยืนยันที่ Serialize เป็น Base64URL เรียบร้อยแล้ว
 * @returns {Object} ผลลัพธ์การบันทึกข้อมูล
 */
export function verifyAndRegister(username, credential) {
    const sessionKey = `fido2_reg_challenge_${username}`;
    const sessionDataStr = sessionStorage.getItem(sessionKey);
    
    if (!sessionDataStr) {
        throw new Error('ไม่พบข้อมูลชั่วคราวของการลงทะเบียน หรือเซสชันหมดอายุแล้ว');
    }
    
    const sessionData = JSON.parse(sessionDataStr);
    
    // ดึงและแปลง clientDataJSON เพื่อตรวจสอบ Challenge
    if (!credential.response || !credential.response.clientDataJSON) {
        throw new Error('ข้อมูลตอบรับจากอุปกรณ์ยืนยันตัวตนไม่ครบถ้วน');
    }
    
    const clientDataJSONStr = decodeBase64URL(credential.response.clientDataJSON);
    const clientData = JSON.parse(clientDataJSONStr);
    
    console.log('[Mock Backend] กำลังตรวจสอบ ClientDataJSON:', clientData);

    // 1. ตรวจสอบว่า Challenge ตรงกับตัวที่ออกให้หรือไม่
    if (clientData.challenge !== sessionData.challenge) {
        throw new Error('ความปลอดภัยล้มเหลว: Challenge ไม่ถูกต้อง (Mismatch)');
    }
    
    // 2. ตรวจสอบว่าเป็นการลงทะเบียนจริงหรือไม่
    if (clientData.type !== 'webauthn.create') {
        throw new Error('การดำเนินการไม่ถูกต้อง: ต้องการขั้นตอนการสร้างคีย์ใหม่');
    }
    
    // 3. ตรวจสอบ Origin (ความปลอดภัย: ป้องกันการทำ Phishing)
    const currentOrigin = window.location.origin;
    if (clientData.origin !== currentOrigin) {
        throw new Error(`ความปลอดภัยล้มเหลว: Origin ไม่ตรงกัน (Expected: ${currentOrigin}, Found: ${clientData.origin})`);
    }

    // บันทึกผู้ใช้และพาสคีย์ลง LocalStorage
    const users = loadUsers();
    
    const newCredential = {
        credentialId: credential.id,
        publicKey: credential.response.publicKey || `mock_pubkey_${bufferToBase64URL(crypto.getRandomValues(new Uint8Array(20)))}`,
        algorithm: credential.response.algorithm || -7,
        signCount: 0,
        transports: credential.response.transports || ["internal"]
    };

    users[username] = {
        username: sessionData.username,
        firstName: sessionData.firstName,
        lastName: sessionData.lastName,
        phoneNumber: sessionData.phoneNumber,
        createdAt: new Date().toISOString(),
        credentials: [newCredential]
    };

    saveUsers(users);
    
    // ลบ Challenge ชั่วคราวออกจาก Session
    sessionStorage.removeItem(sessionKey);
    
    console.log(`[Mock Backend] ลงทะเบียนสำเร็จสำหรับ ${username}! บันทึกข้อมูลคีย์สาธารณะแล้ว:`, newCredential);

    return {
        success: true,
        message: 'ลงทะเบียนระบบตรวจสอบสิทธิ์สำเร็จแล้ว'
    };
}

/**
 * =========================================================================
 * AUTHENTICATION FLOW (กระบวนการเข้าสู่ระบบ)
 * =========================================================================
 */

/**
 * 1. สร้าง Option สำหรับผู้ใช้งานเพื่อเรียกใช้ในการล็อกอิน
 * 
 * @param {string} username 
 * @returns {Object} Option ส่งต่อให้ navigator.credentials.get
 */
export function generateAuthenticationOptions(username) {
    if (!username) {
        throw new Error('กรุณากรอก Username');
    }

    const users = loadUsers();
    const user = users[username];

    if (!user) {
        throw new Error(`ไม่พบ Username "${username}" ในระบบ กรุณาลงทะเบียนก่อน`);
    }

    if (!user.credentials || user.credentials.length === 0) {
        throw new Error('ไม่พบข้อมูลเครื่องมือยืนยันตัวตนที่ลงทะเบียนไว้ของผู้ใช้งานนี้');
    }

    // สร้าง Challenge ขนาด 32 bytes แบบสุ่ม
    const challengeBuffer = crypto.getRandomValues(new Uint8Array(32));
    const challenge = bufferToBase64URL(challengeBuffer);

    // บันทึกข้อมูล Challenge ชั่วคราวลงใน sessionStorage
    const sessionData = {
        challenge,
        username,
        type: 'authentication',
        createdAt: Date.now()
    };
    
    sessionStorage.setItem(`fido2_auth_challenge_${username}`, JSON.stringify(sessionData));

    console.log(`[Mock Backend] ออกข้อกำหนดท้าทายสำหรับ Login (User: ${username}):`, sessionData);

    // ดึงค่า Credential ID ทั้งหมดที่ผู้ใช้เคยลงทะเบียนไว้
    const allowCredentials = user.credentials.map(cred => ({
        type: "public-key",
        id: cred.credentialId,
        transports: cred.transports
    }));

    return {
        challenge,
        rpId: window.location.hostname,
        allowCredentials,
        timeout: 60000,
        userVerification: "preferred"
    };
}

/**
 * 2. ตรวจสอบลายมือชื่อดิจิทัลและความถูกต้องของการเข้าสู่ระบบ
 * 
 * @param {string} username 
 * @param {Object} credential ข้อมูลสิทธิ์เข้าใช้งานที่ Serialize เป็น Base64URL เรียบร้อยแล้ว
 * @returns {Object} ข้อมูลผู้ใช้หากการเข้าสู่ระบบผ่านการตรวจสอบ
 */
export function verifyAndLogin(username, credential) {
    const sessionKey = `fido2_auth_challenge_${username}`;
    const sessionDataStr = sessionStorage.getItem(sessionKey);
    
    if (!sessionDataStr) {
        throw new Error('ไม่พบข้อมูลชั่วคราวสำหรับการเข้าสู่ระบบ หรือเซสชันหมดอายุแล้ว');
    }

    const sessionData = JSON.parse(sessionDataStr);
    const users = loadUsers();
    const user = users[username];

    if (!user) {
        throw new Error('ไม่พบข้อมูลผู้ใช้งาน');
    }

    // ตรวจสอบ clientDataJSON
    if (!credential.response || !credential.response.clientDataJSON) {
        throw new Error('ข้อมูลตอบรับจากเครื่องมือไม่ครบถ้วน');
    }

    const clientDataJSONStr = decodeBase64URL(credential.response.clientDataJSON);
    const clientData = JSON.parse(clientDataJSONStr);

    console.log('[Mock Backend] กำลังตรวจสอบ ClientDataJSON ในขั้นตอนล็อกอิน:', clientData);

    // 1. ตรวจสอบ Challenge
    if (clientData.challenge !== sessionData.challenge) {
        throw new Error('ความปลอดภัยล้มเหลว: Challenge ไม่ตรงกับข้อมูลเริ่มต้น');
    }

    // 2. ตรวจสอบ Type
    if (clientData.type !== 'webauthn.get') {
        throw new Error('การดำเนินการไม่ถูกต้อง: ต้องการขั้นตอนเรียกใช้งานคีย์ที่มีอยู่');
    }

    // 3. ตรวจสอบ Origin
    const currentOrigin = window.location.origin;
    if (clientData.origin !== currentOrigin) {
        throw new Error(`ความปลอดภัยล้มเหลว: Origin ไม่ถูกต้อง (Expected: ${currentOrigin})`);
    }

    // 4. ตรวจสอบความถูกต้องของ Credential ID ว่าเป็นของยูสเซอร์จริงหรือไม่
    const userCred = user.credentials.find(cred => cred.credentialId === credential.id);
    if (!userCred) {
        throw new Error('ความปลอดภัยล้มเหลว: อุปกรณ์นี้ไม่ได้ลงทะเบียนผูกไว้กับผู้ใช้งานนี้');
    }

    // 5. คำชี้แจงการตรวจสอบลายมือชื่อ (Cryptographic Signature Verification)
    console.warn(
        `%c[Mock Backend Security Info]%c ในระบบจริง (Real Backend Server) 
        จะทำการนำคีย์สาธารณะ (Public Key): "${userCred.publicKey}" ที่จัดเก็บไว้ 
        มาถอดรหัสและตรวจสอบคู่ลายมือชื่อดิจิทัล (Signature): "${credential.response.signature}" 
        ร่วมกับ AuthenticatorData เพื่อยืนยันว่า Private Key ที่ฝังบนอุปกรณ์จริงเป็นผู้ลงนาม 
        (ในส่วน Mock Frontend นี้จะสมมติการตรวจสอบนี้สำเร็จผ่านกระบวนการ Matching ข้อมูล ID และ Challenge ข้างต้น)`,
        'color: #ff9800; font-weight: bold;', 'color: inherit;'
    );

    // อัปเดต signCount จำลองจำนวนครั้งล็อกอิน
    userCred.signCount += 1;
    saveUsers(users);

    // ลบเซสชันออกหลังเข้าสำเร็จ
    sessionStorage.removeItem(sessionKey);

    console.log(`[Mock Backend] เข้าสู่ระบบสำเร็จสำหรับผู้ใช้: ${username} (จำนวนล็อกอินสะสม: ${userCred.signCount})`);

    return {
        success: true,
        message: 'เข้าสู่ระบบด้วย Passkey สำเร็จแล้ว',
        user: {
            username: user.username,
            firstName: user.firstName,
            lastName: user.lastName,
            phoneNumber: user.phoneNumber
        }
    };
}
