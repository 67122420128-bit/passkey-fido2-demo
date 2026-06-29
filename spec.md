# System Specification & Project Plan
## ระบบยืนยันตัวตนไร้รหัสผ่านด้วยมาตรฐาน FIDO2 (WebAuthn)

เอกสารนี้ทำหน้าที่เป็นข้อกำหนดระบบ (System Specification) และแผนการดำเนินงาน (Project Plan) สำหรับการพัฒนาระบบการลงทะเบียนและเข้าสู่ระบบแบบไร้รหัสผ่าน (Passwordless Authentication) โดยใช้มาตรฐาน FIDO2 / WebAuthn API พร้อมการจำลองระบบหลังบ้าน (Mock Backend) ในเบราว์เซอร์

---

## 1. Project Overview (ภาพรวมโปรเจกต์และวัตถุประสงค์)

### 1.1 วัตถุประสงค์
เพื่อพัฒนาเว็บแอปพลิเคชันต้นแบบ (Prototype/Demo) ที่แสดงการทำงานของการยืนยันตัวตนแบบไร้รหัสผ่านด้วยมาตรฐาน **FIDO2 (WebAuthn)** ซึ่งช่วยให้ผู้ใช้สามารถลงทะเบียนและเข้าสู่ระบบผ่านอุปกรณ์ยืนยันตัวตนระดับฮาร์ดแวร์หรือแพลตฟอร์ม (เช่น Touch ID, Face ID, Windows Hello, หรือ YubiKey) โดยไม่ต้องกรอกรหัสผ่านแบบเดิม ช่วยเพิ่มทั้งความปลอดภัยและความสะดวกในการใช้งาน (User Experience)

### 1.2 ขอบเขตการทำงาน (Scope)
*   **Frontend-Only with Mock Backend:** ระบบจะทำงานบนฝั่ง Client ทั้งหมด โดยจำลองกระบวนการทำงานของ Relying Party (Server Backend) ด้วย In-Memory State และ LocalStorage เพื่อให้สามารถรัน Demo ได้ทันทีโดยไม่ต้องเชื่อมต่อกับฐานข้อมูลหรือ API Server จริง
*   **WebAuthn API Integration:** เรียกใช้ฟังก์ชันพื้นฐานของบราวเซอร์ ได้แก่ `navigator.credentials.create` (สำหรับการลงทะเบียน) และ `navigator.credentials.get` (สำหรับการเข้าสู่ระบบ)
*   **UI/UX Premium Design:** ออกแบบหน้าจอการใช้งานที่มีความสวยงาม ทันสมัย แบบ Responsive ด้วย Vanilla CSS หรือ Tailwind CSS โดยเน้นการสร้าง Micro-animations และสถานะการทำงาน (Loading, Success, Error) ที่ชัดเจน

---

## 2. System Architecture & Flow (สถาปัตยกรรมและการไหลของข้อมูล)

ระบบจะแบ่งออกเป็น 3 ส่วนหลักบน Client-side ได้แก่:
1.  **UI Controller (app.js):** จัดการเหตุการณ์บนหน้าจอ (DOM Events) และการแสดงผล UI
2.  **WebAuthn Client Engine (webauthn-client.js):** จัดการการแปลงข้อมูล (ArrayBuffer <=> Base64URL) และเรียกใช้งาน WebAuthn API ของเบราว์เซอร์
3.  **Mock Backend Server (mock-backend.js):** จำลองการทำงานของ Backend Server ในการสร้าง Challenge, จัดการข้อมูลผู้ใช้ และเก็บข้อมูลคู่กุญแจสาธารณะ (Public Key Credentials) ลงใน LocalStorage

### 2.1 Registration Flow (กระบวนการลงทะเบียนเครื่องมือยืนยันตัวตน)

กระบวนการสร้าง Credential ใหม่สำหรับผู้ใช้งานรายใหม่ มีขั้นตอนดังนี้:

```mermaid
sequenceDiagram
    autonumber
    actor User as ผู้ใช้งาน
    participant UI as UI Controller (app.js)
    participant Client as WebAuthn Engine
    participant MockBE as Mock Backend (mock-backend.js)
    participant Browser as Browser/Authenticator

    User->>UI: กรอก Username, ชื่อ, นามสกุล, เบอร์โทร และกด Register
    UI->>MockBE: Request Registration Options (Username, Name)
    Note over MockBE: 1. ตรวจสอบว่า Username ซ้ำหรือไม่<br/>2. สร้างสุ่ม Challenge (32 bytes)<br/>3. กำหนดค่า RP ID & User ID
    MockBE-->>UI: ส่ง Registration Options (JSON)
    UI->>Client: Pass options & แปลง Base64URL เป็น ArrayBuffer
    Client->>Browser: navigator.credentials.create(options)
    Note over Browser: ขอให้ผู้ใช้สแกนนิ้ว/ใบหน้า/กรอก PIN<br/>เพื่อสร้าง Key Pair ใหม่ในอุปกรณ์
    Browser-->>Client: ส่ง PublicKeyCredential Object กลับมา
    Client->>UI: แปลง ArrayBuffer ใน Credential เป็น Base64URL
    UI->>MockBE: Submit Credential & ข้อมูลผู้ใช้ (Firstname, Lastname, Phone)
    Note over MockBE: บันทึกข้อมูล Credential ID, Public Key,<br/>และข้อมูลผู้ใช้ลงใน LocalStorage
    MockBE-->>UI: ผลการลงทะเบียนสำเร็จ (Registration Success)
    UI->>User: แสดงหน้าจอแจ้งเตือนลงทะเบียนสำเร็จ
```

**คำอธิบายขั้นตอนการลงทะเบียน:**
1.  ผู้ใช้กรอกข้อมูลส่วนตัวในหน้า Registration Form
2.  Mock Backend สร้าง Challenge แบบสุ่มและกำหนดค่าเริ่มต้น เช่น Relying Party Info (`rp`), ข้อมูลผู้ใช้ (`user`), พารามิเตอร์ของอัลกอริทึมเข้ารหัส (`pubKeyCredParams`)
3.  WebAuthn Engine แปลงค่าข้อมูลไบนารีจาก Backend ที่ส่งมาในรูปแบบ Base64 ให้เป็น `ArrayBuffer`
4.  เรียกใช้ `navigator.credentials.create()` เพื่อปลุก Authenticator บนอุปกรณ์ของผู้ใช้งานทำการสร้างคู่กุญแจ (Public/Private Key Pair)
5.  เมื่อผู้ใช้ยืนยันตัวตนสำเร็จบนอุปกรณ์ (เช่น สแกนนิ้วมือ) เบราว์เซอร์จะส่ง PublicKeyCredential กลับคืนมา
6.  ตัวแปลงข้อมูลจะทำการ Serialize ข้อมูลเหล่านั้นให้เป็น JSON (แปลง ArrayBuffer เป็น Base64URL) แล้วส่งไปบันทึกที่ Mock Backend (LocalStorage)

---

### 2.2 Authentication Flow (กระบวนการเข้าสู่ระบบ)

กระบวนการยืนยันตัวตนเพื่อเข้าใช้งานระบบ มีขั้นตอนดังนี้:

```mermaid
sequenceDiagram
    autonumber
    actor User as ผู้ใช้งาน
    participant UI as UI Controller (app.js)
    participant Client as WebAuthn Engine
    participant MockBE as Mock Backend (mock-backend.js)
    participant Browser as Browser/Authenticator

    User->>UI: กรอก Username และกด Login
    UI->>MockBE: Request Authentication Options (Username)
    Note over MockBE: 1. ค้นหาผู้ใช้จาก LocalStorage<br/>2. สร้างสุ่ม Challenge (32 bytes)<br/>3. ดึงรายการ Credential IDs ที่ลงทะเบียนไว้
    MockBE-->>UI: ส่ง Authentication Options (JSON)
    UI->>Client: Pass options & แปลง Base64URL เป็น ArrayBuffer
    Client->>Browser: navigator.credentials.get(options)
    Note over Browser: ปลุกเครื่องมือยืนยันตัวตน<br/>ให้ลงลายมือชื่อดิจิทัลบน Challenge
    Browser-->>Client: ส่ง Assertion (Signature & AuthenticatorData) กลับมา
    Client->>UI: แปลง ArrayBuffer ใน Assertion เป็น Base64URL
    UI->>MockBE: Submit Assertion ยืนยันตัวตน
    Note over MockBE: ตรวจสอบข้อมูล (ในระบบจริงจะใช้กุญแจสาธารณะตรวจ Signature<br/>ระบบ Mock จะทำการตรวจสอบ Credential ID matching)
    MockBE-->>UI: ส่งข้อมูลผู้ใช้ (ชื่อ, นามสกุล, เบอร์โทร) กลับไป
    UI->>User: แสดงหน้าจอ Dashboard เข้าสู่ระบบสำเร็จพร้อมข้อมูลส่วนตัว
```

**คำอธิบายขั้นตอนการเข้าสู่ระบบ:**
1.  ผู้ใช้กรอก Username ในหน้า Authentication Form
2.  Mock Backend ค้นหาข้อมูลผู้ใช้ในระบบ หากพบ จะดึงค่า Credential ID ที่เคยลงทะเบียนไว้ พร้อมกับสร้าง Challenge ใหม่ขึ้นมา
3.  Client Engine แปลงข้อมูลตัวเลือกให้อยู่ในรูป `ArrayBuffer` และเรียก `navigator.credentials.get()`
4.  ผู้ใช้งานสแกนนิ้ว/ใบหน้าเพื่ออนุญาตให้อุปกรณ์ลงลายมือชื่อดิจิทัล (Digital Signature) บน Challenge ด้วย Private Key ที่เก็บอย่างปลอดภัยในอุปกรณ์
5.  ส่งลายมือชื่อดิจิทัลและข้อมูลการยืนยันกลับไปยัง Mock Backend
6.  Mock Backend ตรวจสอบข้อมูลความถูกต้อง หากเรียบร้อย ระบบจะอนุมัติการเข้าสู่ระบบและส่งคืนข้อมูลชื่อ นามสกุล และเบอร์โทรศัพท์ของผู้ใช้งานเพื่อไปแสดงผลบน Dashboard

---

## 3. Tech Stack & Tools (เทคโนโลยีและเครื่องมือที่เลือกใช้)

| ประเภทเทคโนโลยี | เครื่องมือที่เลือกใช้ | เหตุผลและบทบาทหน้าที่ |
| :--- | :--- | :--- |
| **Frontend Language** | HTML5, CSS3, JavaScript (ES6+) | พัฒนาในรูปแบบ Native Web (Vanilla) เพื่อความเร็ว น้ำหนักเบา และลดความซับซ้อนของ Build Tools |
| **Styling Framework** | Tailwind CSS (ผ่าน CDN) หรือ Vanilla CSS | ช่วยให้การออกแบบหน้าจอทำได้สะดวกรวดเร็ว ได้ดีไซน์ที่หรูหรา (Premium UI) เช่น Glassmorphism, Modern Cards, และ Dark/Light Mode |
| **Web API** | Web Authentication API (WebAuthn) | ฟังก์ชันดั้งเดิมของเบราว์เซอร์ยุคใหม่ในการเข้าถึงฮาร์ดแวร์ยืนยันตัวตน |
| **Local Storage** | Web Storage API (LocalStorage) | ใช้จำลองฐานข้อมูลในการบันทึกคู่กุญแจและข้อมูลโปรไฟล์ของผู้ใช้ |
| **Development Server** | Node.js (Live Server / Vite) | สำหรับรันพัฒนาบนเครื่อง Localhost เพื่อให้สามารถทดลองใช้ WebAuthn API ได้สะดวก |
| **Hosting Platform** | Vercel หรือ Netlify | สำหรับการ Deploy ระบบทดสอบจริง ซึ่งจะมี SSL/HTTPS ให้ใช้งานทันทีตามเงื่อนไขความปลอดภัยของ FIDO2 |

---

## 4. Data Structure (โครงสร้างข้อมูล)

ข้อมูลทั้งหมดจะจัดเก็บอยู่ใน LocalStorage ภายใต้คีย์ `fido2_mock_users` โดยมีโครงสร้างดังนี้:

### 4.1 ข้อมูลผู้ใช้และข้อมูลการลงทะเบียน (User Data Structure)
เก็บข้อมูลในรูปแบบของ Object Dictionary ที่ระบุคีย์เป็น `username` เพื่อความรวดเร็วในการค้นหา:

```json
{
  "fido2_mock_users": {
    "john_doe": {
      "username": "john_doe",
      "firstName": "John",
      "lastName": "Doe",
      "phoneNumber": "0812345678",
      "createdAt": "2026-06-29T13:00:00.000Z",
      "credentials": [
        {
          "credentialId": "AR98XyZ...[Base64URL]",
          "publicKey": "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE...[Base64URL]",
          "algorithm": -7,
          "signCount": 0,
          "transports": ["internal", "hybrid"]
        }
      ]
    }
  }
}
```

### รายละเอียดฟิลด์ข้อมูล:
*   `username`: ชื่อผู้ใช้ที่เป็นคีย์ระบุตัวตนที่ไม่ซ้ำกัน
*   `firstName` / `lastName` / `phoneNumber`: ข้อมูลส่วนตัวของผู้ใช้งานสำหรับนำมาจำลองการแสดงผลบนแดชบอร์ดหลังเข้าสู่ระบบสำเร็จ
*   `credentials`: อาร์เรย์ของ Credential ที่ผูกกับตัวผู้ใช้นั้นๆ (ผู้ใช้ 1 คนสามารถลงทะเบียนอุปกรณ์ยืนยันตัวตนได้หลายชิ้น เช่น ลงทะเบียนทั้ง Touch ID บนมือถือ และ YubiKey บนคอมพิวเตอร์)
    *   `credentialId`: ค่า ID ของกุญแจที่สร้างขึ้นจาก Authenticator (ถูกแปลงเป็น Base64URL String เพื่อเก็บใน LocalStorage)
    *   `publicKey`: กุญแจสาธารณะที่ดึงมาจาก PublicKeyCredential Response (ถูกแปลงเป็น Base64URL String ในระบบจริงจะใช้คีย์นี้ไปตรวจสอบการลงลายมือชื่อ)
    *   `algorithm`: รหัสอัลกอริทึมที่ใช้ในระบบเข้ารหัส เช่น `-7` หมายถึง ES256 (ECDSA using P-256 and SHA-256) ซึ่งเป็นค่ามาตรฐาน
    *   `signCount`: ตัวนับจำนวนครั้งที่ใช้กุญแจนี้ในการเข้าสู่ระบบ เพื่อป้องกันการทำ Replay Attack

---

## 5. Step-by-Step Implementation Plan (แผนการพัฒนาระบบ)

การดำเนินงานจะแบ่งออกเป็น 4 เฟสหลัก เพื่อผลลัพธ์ที่เป็นระเบียบและง่ายต่อการทดสอบ:

```mermaid
gantt
    title แผนการพัฒนาระบบ FIDO2 WebAuthn Demo
    dateFormat  YYYY-MM-DD
    section Phase 1: Setup & UI
    จัดเตรียมโครงสร้างโฟลเดอร์โครงการ           :active, p1_1, 2026-06-29, 1d
    ออกแบบหน้าจอ UI Premium Glassmorphism      :active, p1_2, after p1_1, 2d
    section Phase 2: Mock Backend
    เขียนระบบจำลอง Backend & LocalStorage     :p2_1, after p1_2, 2d
    section Phase 3: WebAuthn
    เขียนตัวแปลง ArrayBuffer <-> Base64       :p3_1, after p2_1, 1d
    พัฒนาฟังก์ชันลงทะเบียน (Registration)      :p3_2, after p3_1, 2d
    พัฒนาฟังก์ชันเข้าสู่ระบบ (Authentication)    :p3_3, after p3_2, 2d
    section Phase 4: Deploy & Test
    ทดสอบระบบจำลองบนเครื่องผู้พัฒนา            :p4_1, after p3_3, 1d
    Deploy ขึ้น Vercel และทดสอบบนอุปกรณ์จริง     :p4_2, after p4_1, 1d
```

### Phase 1: Preparation & UI Styling
*   **Step 1.1:** สร้างโครงสร้างของโปรเจกต์ ซึ่งมีไฟล์หลักได้แก่:
    *   `index.html` (สำหรับโครงสร้างหน้าเว็บ)
    *   `style.css` (สำหรับระบบดีไซน์)
    *   `app.js` (ควบคุม Logic หน้าบ้าน)
    *   `webauthn-client.js` (ควบคุมการติดต่อ WebAuthn API)
    *   `mock-backend.js` (ควบคุมข้อมูลระบบหลังบ้านจำลอง)
*   **Step 1.2:** ออกแบบ UI สไตล์ Glassmorphism ด้วยธีมโมเดิร์น ดาร์กโหมดสลับไลท์โหมด มีการวางเลย์เอาท์แบ่งแยกแท็บชัดเจนระหว่าง **ลงทะเบียน (Register)** และ **เข้าสู่ระบบ (Login)** และมีหน้าจอสำเร็จรูปสำหรับ **แดชบอร์ด (Dashboard)** หลังเข้าสำเร็จ

### Phase 2: Mock Backend Utility
*   **Step 2.1:** เขียนฟังก์ชันใน `mock-backend.js` เพื่อจำลอง API:
    *   `generateRegistrationOptions(username, firstName, lastName, phoneNumber)`: สร้าง Option ส่งให้ Client
    *   `verifyAndRegister(credentialData)`: ตรวจสอบความถูกต้องและบันทึกผู้ใช้ลงใน LocalStorage
    *   `generateAuthenticationOptions(username)`: ดึงข้อมูลการลงทะเบียนของผู้ใช้และสร้าง Challenge สำหรับการ Login
    *   `verifyAndLogin(assertionData)`: ตรวจสอบลายมือชื่อและยืนยันการเข้าสู่ระบบ

### Phase 3: WebAuthn Engine Integration
*   **Step 3.1:** พัฒนายูทิลิตี้การแปลงข้อมูลไบนารี เนื่องจาก API WebAuthn ของเบราว์เซอร์รับส่งข้อมูลในรูปแบบ `ArrayBuffer` แต่การสื่อสารมักใช้ JSON (Base64URL)
*   **Step 3.2:** สร้างระบบเรียกใช้งานคำสั่งลงทะเบียนเครื่องยืนยันตัวตน:
    *   ส่งค่าออพชันที่ถูกจัดเตรียมให้ `navigator.credentials.create()`
    *   รับผลลัพธ์และแปลงค่าเพื่อส่งไปบันทึกที่ Mock Backend
*   **Step 3.3:** สร้างระบบตรวจสอบสิทธิ์เข้าใช้งาน:
    *   ส่งออพชันท้าทายให้ `navigator.credentials.get()`
    *   รับค่าผลลัพธ์ของระบบความปลอดภัยและส่งไปยืนยันกับ Mock Backend

### Phase 4: Deployment & Validation
*   **Step 4.1:** เปิดใช้งาน HTTPS หรือใช้งานบน localhost เพื่อการดีบั๊กและตรวจสอบการทำงาน
*   **Step 4.2:** อัปโหลดโครงการขึ้นแพลตฟอร์ม Vercel / Netlify เพื่อเปิดใช้งาน HTTPS และทดสอบผ่านอุปกรณ์จริง เช่น สมาร์ทโฟน (Touch ID/Face ID) หรือแล็ปท็อป (Windows Hello/Mac Touch ID)

---

## 6. Security & Deployment Considerations (ข้อควรระวังและประเด็นความมั่นคงปลอดภัย)

### 6.1 ข้อจำกัดความปลอดภัยของ WebAuthn API
*   **ความจำเป็นของ HTTPS:** มาตรฐาน WebAuthn จะปิดไม่ให้เรียกใช้งานบนโปรโตคอลที่ไม่ปลอดภัย (HTTP) เว้นแต่การรันบน `localhost` หรือ `127.0.0.1` เพื่อการพัฒนาเท่านั้น ดังนั้นในการจำลองการใช้งานบนมือถือหรือการเปิดใช้งานบน Production จะต้องรันอยู่ภายใต้ใบรับรอง SSL/TLS ที่ถูกต้อง (HTTPS) เท่านั้น

### 6.2 ข้อจำกัดของการ Mock Backend (ความปลอดภัยฝั่งไคลเอนต์)
*   **การทดสอบเพื่อการศึกษาเรียนรู้:** การจำลองนี้ทำขึ้นเพื่อความสะดวกในการจัดแสดง (Demonstration) และการศึกษาการใช้งาน API 
*   **ความเสี่ยงของ LocalStorage:** ในระบบจริง ข้อมูลความปลอดภัยและ Challenge ห้ามประมวลผลหรือเก็บที่ LocalStorage บนเบราว์เซอร์ เนื่องจากเสี่ยงต่อการถูกเจาะระบบผ่านช่องโหว่ XSS (Cross-Site Scripting)
*   **การตรวจสอบลายมือชื่อแบบจำลอง (Mock Verification):** ในระบบ Mock จะไม่มีการถอดรหัสและตรวจสอบลายมือชื่อ (Cryptographic Signature Verification) จริงๆ แต่จะเน้นการตรวจสอบการจับคู่ค่าของ Credential ID และ User Identifier หากจะขยายผลไปใช้ในงานจริง จะต้องย้าย Logic ใน `mock-backend.js` ไปรันอยู่บนเซิร์ฟเวอร์จริงและใช้ Library สำหรับ WebAuthn Verification โดยเฉพาะ (เช่น SimpleWebAuthn สำหรับ Node.js)
