/**
 * UI Controller (app.js)
 * 
 * ทำหน้าที่เชื่อมโยงระหว่างหน้าจอ UI (index.html), WebAuthn Client Utility (webauthn-client.js)
 * และระบบจำลองหลังบ้าน (mock-backend.js) มีการจัดการ Loading State และดักจับ Error
 * จากเบราว์เซอร์อย่างเป็นระบบและสวยงาม
 */

import * as MockBackend from './mock-backend.js';
import * as WebAuthnClient from './webauthn-client.js';

// ลงทะเบียนใช้งานไอคอน Lucide เมื่อเอกสารโหลดเสร็จ
document.addEventListener('DOMContentLoaded', () => {
    if (window.lucide) {
        window.lucide.createIcons();
    }
});

/**
 * จัดการแสดงสถานะ Loading หรือคืนค่าสถานะปกติบนฟอร์ม
 * 
 * @param {string} formId ID ของฟอร์มที่จะทำ Loading
 * @param {boolean} isLoading มีสถานะกำลังโหลดหรือไม่
 * @param {string} loadingText ข้อความที่ต้องการแสดงขณะโหลด
 */
function toggleLoading(formId, isLoading, loadingText = 'กำลังประมวลผล...') {
    const form = document.getElementById(formId);
    if (!form) return;

    const submitBtn = form.querySelector('button[type="submit"]');
    const inputs = form.querySelectorAll('input');

    if (isLoading) {
        // เซฟ HTML ดั้งเดิมเก็บไว้ใน Element Dataset
        submitBtn.dataset.originalContent = submitBtn.innerHTML;
        
        // Disable ทั้งช่องกรอกข้อมูลและปุ่มส่ง
        inputs.forEach(input => input.disabled = true);
        submitBtn.disabled = true;

        // เปลี่ยนเนื้อหาในปุ่มเป็นสปินเนอร์หมุนๆ (Tailwind Animate Spin)
        submitBtn.innerHTML = `
            <svg class="animate-spin -ml-1 mr-3 h-5 w-5 text-indigo-200 inline-block" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <span>${loadingText}</span>
        `;
        submitBtn.classList.add('opacity-90', 'cursor-not-allowed');
    } else {
        // คืนสถานะการกรอกข้อมูล
        inputs.forEach(input => input.disabled = false);
        submitBtn.disabled = false;
        
        // เรียกคืน HTML ดั้งเดิมที่เซฟไว้
        if (submitBtn.dataset.originalContent) {
            submitBtn.innerHTML = submitBtn.dataset.originalContent;
        }
        submitBtn.classList.remove('opacity-90', 'cursor-not-allowed');
    }
}

/**
 * ระบบแสดงผลข้อความแจ้งเตือน (Toast Notification) 
 * 
 * @param {string} message 
 * @param {'success'|'error'|'info'} type 
 */
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    let bgColor = 'bg-slate-900/90 border-white/10 text-slate-100';
    let iconName = 'info';
    let iconColor = 'text-indigo-400';
    let shadowColor = 'shadow-black/50';

    if (type === 'success') {
        bgColor = 'bg-slate-900/90 border-emerald-500/20 text-slate-100';
        iconName = 'check-circle';
        iconColor = 'text-emerald-400';
        shadowColor = 'shadow-neon-emerald';
    } else if (type === 'error') {
        bgColor = 'bg-slate-900/90 border-rose-500/20 text-slate-100';
        iconName = 'alert-triangle';
        iconColor = 'text-rose-400';
        shadowColor = 'shadow-rose-950/20';
    }

    const toast = document.createElement('div');
    toast.className = `toast flex items-center gap-3 p-4 rounded-2xl border backdrop-blur-md shadow-lg pointer-events-auto transition-all duration-300 ${bgColor} ${shadowColor}`;
    
    toast.innerHTML = `
        <div class="${iconColor} flex-shrink-0">
            <i data-lucide="${iconName}" class="w-5 h-5"></i>
        </div>
        <div class="text-xs font-semibold leading-relaxed flex-1">${message}</div>
        <button class="text-slate-500 hover:text-slate-300 flex-shrink-0" onclick="this.parentElement.remove()">
            <i data-lucide="x" class="w-4 h-4"></i>
        </button>
    `;

    container.appendChild(toast);
    
    // โหลดไอคอนเฉพาะสำหรับ Toast
    if (window.lucide) {
        window.lucide.createIcons({
            attrs: { class: ['lucide-icon'] },
            nameAttr: 'data-lucide',
            node: toast
        });
    }

    // หายไปเองเมื่อครบ 4.5 วินาที
    setTimeout(() => {
        toast.classList.add('toast-exit');
        toast.addEventListener('animationend', () => {
            toast.remove();
        });
    }, 4500);
}

/**
 * =========================================================================
 * REGISTRATION PROCESS (ขั้นตอนลงทะเบียนเครื่องสแกน)
 * =========================================================================
 */
window.addEventListener('register-submit', async (e) => {
    const { username, firstName, lastName, phoneNumber } = e.detail;
    
    // 1. เปลี่ยนปุ่มและฟอร์มให้อยู่ในสถานะ Loading
    toggleLoading('form-register', true, 'กำลังสร้างคำขอลงทะเบียน...');

    try {
        // 2. เรียกเซิร์ฟเวอร์จำลองเพื่อออก Option ความท้าทาย
        const options = MockBackend.generateRegistrationOptions(username, firstName, lastName, phoneNumber);
        
        // 3. แปลง Base64URL ใน Option ให้เป็น ArrayBuffer
        const preparedOptions = WebAuthnClient.prepareRegistrationOptions(options);
        
        // ปรับปรุง Loading Text เพื่อแจ้งสถานะสแกนนิ้วแก่ผู้ใช้
        toggleLoading('form-register', true, 'กรุณาสแกนนิ้ว/ใบหน้า/กรอก PIN...');
        showToast('กรุณายืนยันตัวตนผ่านอุปกรณ์ฮาร์ดแวร์เพื่อสร้างคู่กุญแจความปลอดภัย', 'info');

        // 4. สั่งเบราว์เซอร์ปลุกเครื่องมือความปลอดภัย
        const credential = await navigator.credentials.create({
            publicKey: preparedOptions
        });

        toggleLoading('form-register', true, 'กำลังบันทึกกุญแจสาธารณะ...');

        // 5. แปลงผลลัพธ์ของ Authenticator ให้อยู่ในรูป Base64URL JSON
        const serializedCredential = WebAuthnClient.serializeRegistrationCredential(credential);

        // 6. ส่งข้อมูลลงลายมือชื่อไปเซฟยัง LocalStorage
        const result = MockBackend.verifyAndRegister(username, serializedCredential);

        if (result.success) {
            showToast('ลงทะเบียนเครื่องยืนยันตัวตนสำเร็จ! กำลังนำคุณไปหน้าเข้าสู่ระบบ...', 'success');
            
            // ล้างฟอร์ม
            document.getElementById('form-register').reset();
            
            // เปลี่ยนหน้าเข้าสู่ระบบอัตโนมัติ
            setTimeout(() => {
                window.switchTab('login');
                const loginInput = document.getElementById('login-username');
                loginInput.value = username;
                loginInput.focus();
            }, 1500);
        }
    } catch (err) {
        console.error('[App Registry Error]:', err);
        handleWebAuthnError(err, 'ลงทะเบียนคีย์ไม่สำเร็จ');
    } finally {
        // ปิดสถานะกำลังโหลด
        toggleLoading('form-register', false);
    }
});

/**
 * =========================================================================
 * AUTHENTICATION PROCESS (ขั้นตอนการเข้าสู่ระบบแบบไร้รหัสผ่าน)
 * =========================================================================
 */
window.addEventListener('login-submit', async (e) => {
    const { username } = e.detail;
    
    // 1. สลับฟอร์มล็อกอินเข้าสู่สถานะกำลังโหลด
    toggleLoading('form-login', true, 'กำลังค้นหาบัญชี...');

    try {
        // 2. เรียก Mock Backend ขอ Challenge ลงลายมือชื่อ
        const options = MockBackend.generateAuthenticationOptions(username);
        
        // 3. แปลง JSON Base64 ให้เป็น Binary ArrayBuffer
        const preparedOptions = WebAuthnClient.prepareAuthenticationOptions(options);

        // อัปเดตข้อความบนปุ่ม
        toggleLoading('form-login', true, 'กรุณาสแกนลายนิ้วมือ/ใบหน้า...');
        showToast('กรุณาสแกนนิ้วมือ ใบหน้า หรือ PIN เพื่อสร้างลายมือชื่อดิจิทัล', 'info');

        // 4. รันระบบ WebAuthn API ฝั่งตรวจสอบสิทธิ์
        const credential = await navigator.credentials.get({
            publicKey: preparedOptions
        });

        toggleLoading('form-login', true, 'กำลังส่งไปยืนยันตัวตน...');

        // 5. แปลงค่าผลลัพธ์พร้อมลายมือชื่อกลับเป็น Base64URL
        const serializedAssertion = WebAuthnClient.serializeAuthenticationCredential(credential);

        // 6. ส่งไป Verify กับข้อมูลใน LocalStorage
        const result = MockBackend.verifyAndLogin(username, serializedAssertion);

        if (result.success) {
            showToast(`เข้าสู่ระบบสำเร็จ ยินดีต้อนรับกลับมาครับ!`, 'success');
            
            // นำผลลัพธ์ข้อมูลผู้ใช้ไปเขียนลงฟิลด์ Dashboard
            document.getElementById('db-username').textContent = `@${result.user.username}`;
            document.getElementById('db-fullname').textContent = `${result.user.firstName} ${result.user.lastName}`;
            document.getElementById('db-phone').textContent = result.user.phoneNumber;
            
            // สร้างอักษรย่อสำหรับ Avatar
            const initial = (result.user.firstName.charAt(0) + result.user.lastName.charAt(0)).toUpperCase();
            document.getElementById('db-avatar').textContent = initial;

            // สลับจอแสดงผล (Hide Auth, Show Dashboard)
            document.getElementById('auth-panel').classList.add('hidden');
            document.getElementById('dashboard-panel').classList.remove('hidden');
            
            // เปลี่ยน Title หน้าแอป
            document.getElementById('app-title').textContent = 'User Dashboard';
            document.getElementById('app-subtitle').textContent = 'ระบบเข้าใช้สำเร็จผ่าน FIDO2 Passkey';
            
            if (window.lucide) {
                window.lucide.createIcons();
            }
        }
    } catch (err) {
        console.error('[App Login Error]:', err);
        handleWebAuthnError(err, 'การเข้าสู่ระบบล้มเหลว');
    } finally {
        // ปิดสถานะการโหลด
        toggleLoading('form-login', false);
    }
});

/**
 * =========================================================================
 * LOGOUT PROCESS (ขั้นตอนออกจากระบบ)
 * =========================================================================
 */
window.addEventListener('logout', () => {
    // รีเซ็ตค่าและสลับ UI กลับ
    document.getElementById('login-username').value = '';
    document.getElementById('dashboard-panel').classList.add('hidden');
    document.getElementById('auth-panel').classList.remove('hidden');
    
    // ตั้งแท็บเริ่มแรกเป็นเข้าสู่ระบบ
    window.switchTab('login');

    // คืนค่าหัวข้อดั้งเดิม
    document.getElementById('app-title').textContent = 'Passkey Portal';
    document.getElementById('app-subtitle').textContent = 'ระบบยืนยันตัวตนไร้รหัสผ่านด้วย FIDO2 (WebAuthn)';
    
    showToast('ออกจากเซสชันปัจจุบันสำเร็จแล้ว', 'info');
    
    if (window.lucide) {
        window.lucide.createIcons();
    }
});

/**
 * ฟังก์ชันคัดกรองแปลง Error ของ WebAuthn ให้ผู้ใช้อ่านรู้เรื่อง
 * 
 * @param {DOMException|Error} err 
 * @param {string} fallbackTitle หัวข้อข้อผิดพลาดเริ่มต้น
 */
function handleWebAuthnError(err, fallbackTitle) {
    let friendlyMsg = err.message || 'เกิดความขัดข้องของระบบเครือข่าย';
    
    // ดักจับและแปลงความหมายของ Standard DOMException ใน WebAuthn API
    if (err.name === 'NotAllowedError') {
        friendlyMsg = 'ขั้นตอนสแกนนิ้วมือ/ใบหน้า ถูกยกเลิกโดยผู้ใช้งาน หรือหมดเวลาสแกนคีย์';
    } else if (err.name === 'SecurityError') {
        friendlyMsg = 'การทำงานไม่ปลอดภัย: ระบบ FIDO2 บังคับใช้เฉพาะบน HTTPS หรือ Localhost เท่านั้น';
    } else if (err.name === 'NotSupportedError') {
        friendlyMsg = 'อุปกรณ์หรือเว็บเบราว์เซอร์นี้ไม่พบฮาร์ดแวร์ตรวจวัดชีวมิติ (Touch ID / Face ID) ที่พร้อมใช้งาน';
    } else if (err.name === 'InvalidStateError') {
        friendlyMsg = 'คีย์นี้ถูกลงทะเบียนผูกไว้กับชื่อบัญชีผู้ใช้งานนี้ในเครื่องเรียบร้อยแล้ว';
    }

    showToast(`${fallbackTitle}: ${friendlyMsg}`, 'error');
}
