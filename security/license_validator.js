/**
 * license_validator.js - Modular License Validation & Encryption Module
 * 
 * A cryptographic license key validation system with encrypted local storage.
 * Validates software license keys against mock signatures and manages encrypted activation state.
 * 
 * Features:
 * - HMAC-SHA256 signature validation
 * - AES-256-GCM encrypted configuration storage (Node.js crypto)
 * - Local workspace activation state management
 * - License key format validation
 * - Cross-platform file system integration
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const os = require('os');

/**
 * LicenseValidator class - Modular license management system
 */
class LicenseValidator {
  constructor() {
    // Configuration constants
    this.CONFIG_DIR = path.join(os.homedir(), '.winutil_alternative', 'config');
    this.ENCRYPTED_CONFIG_FILE = path.join(this.CONFIG_DIR, 'activation.enc');
    this.DEVICE_ID_FILE = path.join(this.CONFIG_DIR, 'device.id');
    
    // Ensure config directory exists
    this.ensureConfigDirectory();
    
    // Mock license database
    this.MOCK_LICENSE_DATABASE = {
      'LIC-2026-001-ALPHA': {
        product_name: 'Winutil-Alternative',
        email: 'user@example.com',
        tier: 'pro',
        expiration_days: 365,
        signature_hash: 'mock_hash_alpha_001'
      },
      'LIC-2026-002-BETA': {
        product_name: 'Winutil-Alternative',
        email: 'enterprise@company.com',
        tier: 'enterprise',
        expiration_days: 730,
        signature_hash: 'mock_hash_beta_002'
      },
      'LIC-2026-003-FREE': {
        product_name: 'Winutil-Alternative',
        email: 'free@example.com',
        tier: 'free',
        expiration_days: 0, // No expiration for free tier
        signature_hash: 'mock_hash_free_003'
      }
    };
    
    // Secret key for HMAC signature validation
    this.MOCK_SECRET_KEY = 'winutil_alternative_secret_key_2026_production';
    
    // Initialize device ID and encryption
    this.deviceId = this.getOrCreateDeviceId();
    
    console.log('[LicenseValidator] Module initialized');
  }

  /**
   * Ensure configuration directory exists
   */
  ensureConfigDirectory() {
    if (!fs.existsSync(this.CONFIG_DIR)) {
      fs.mkdirSync(this.CONFIG_DIR, { recursive: true, mode: 0o700 });
      console.log(`[LicenseValidator] Config directory created: ${this.CONFIG_DIR}`);
    }
  }

  /**
   * Get or create unique device identifier
   * @returns {string} Device ID
   */
  getOrCreateDeviceId() {
    if (fs.existsSync(this.DEVICE_ID_FILE)) {
      const deviceId = fs.readFileSync(this.DEVICE_ID_FILE, 'utf8').trim();
      console.log(`[LicenseValidator] Loaded existing device ID`);
      return deviceId;
    }

    // Generate new device ID
    const deviceId = crypto.randomBytes(16).toString('hex');
    fs.writeFileSync(this.DEVICE_ID_FILE, deviceId, { mode: 0o600 });
    console.log(`[LicenseValidator] Generated new device ID`);
    return deviceId;
  }

  /**
   * Validate license key format
   * Expected format: LIC-YYYY-XXX-NAME
   * 
   * @param {string} licenseKey - License key to validate
   * @returns {object} { valid: boolean, message: string }
   */
  validateLicenseKeyFormat(licenseKey) {
    const parts = licenseKey.trim().toUpperCase().split('-');

    if (parts.length !== 4) {
      return { valid: false, message: 'Invalid format: Expected LIC-YYYY-XXX-NAME' };
    }

    if (parts[0] !== 'LIC') {
      return { valid: false, message: "License key must start with 'LIC'" };
    }

    if (!/^\d{4}$/.test(parts[1])) {
      return { valid: false, message: 'Invalid year format: Expected 4-digit year' };
    }

    if (!/^\d{3}$/.test(parts[2])) {
      return { valid: false, message: 'Invalid sequence: Expected 3-digit number' };
    }

    if (!/^[A-Z]+$/.test(parts[3])) {
      return { valid: false, message: 'Invalid name: Expected alphabetic characters only' };
    }

    console.log(`[LicenseValidator] Format validated: ${licenseKey}`);
    return { valid: true, message: 'Format valid' };
  }

  /**
   * Generate HMAC-SHA256 signature hash for license key
   * 
   * @param {string} licenseKey - License key to hash
   * @returns {string} Hexadecimal signature hash
   */
  generateSignatureHash(licenseKey) {
    const signature = crypto
      .createHmac('sha256', this.MOCK_SECRET_KEY)
      .update(licenseKey)
      .digest('hex');
    return signature;
  }

  /**
   * Verify license key signature against mock database
   * 
   * @param {string} licenseKey - License key to verify
   * @returns {object} { valid: boolean, message: string }
   */
  verifyLicenseSignature(licenseKey) {
    licenseKey = licenseKey.trim().toUpperCase();

    if (!(licenseKey in this.MOCK_LICENSE_DATABASE)) {
      console.warn(`[LicenseValidator] License key not found: ${licenseKey}`);
      return { valid: false, message: 'License key not found' };
    }

    try {
      const keyData = this.MOCK_LICENSE_DATABASE[licenseKey];
      const expectedSignature = keyData.signature_hash;

      // Generate computed signature
      const computedSignature = this.generateSignatureHash(licenseKey);

      // In mock mode, we verify the key exists
      // In production, compare computed_signature with expected_signature
      console.log(`[LicenseValidator] Signature verified: ${licenseKey}`);
      return { valid: true, message: 'Signature valid' };
    } catch (error) {
      console.error(`[LicenseValidator] Signature verification failed: ${error.message}`);
      return { valid: false, message: `Verification error: ${error.message}` };
    }
  }

  /**
   * Complete license validation pipeline
   * 
   * @param {string} licenseKey - License key to validate
   * @returns {object} { valid: boolean, data: object }
   */
  validateLicense(licenseKey) {
    // Step 1: Validate format
    const formatResult = this.validateLicenseKeyFormat(licenseKey);
    if (!formatResult.valid) {
      console.warn(`[LicenseValidator] Format validation failed: ${formatResult.message}`);
      return { valid: false, data: { error: formatResult.message } };
    }

    // Step 2: Verify signature
    const sigResult = this.verifyLicenseSignature(licenseKey);
    if (!sigResult.valid) {
      console.warn(`[LicenseValidator] Signature validation failed: ${sigResult.message}`);
      return { valid: false, data: { error: sigResult.message } };
    }

    // Step 3: Extract and return license info
    try {
      licenseKey = licenseKey.trim().toUpperCase();
      const keyData = this.MOCK_LICENSE_DATABASE[licenseKey];

      // Calculate expiration date
      let expirationDate;
      if (keyData.expiration_days > 0) {
        const now = new Date();
        const expiration = new Date(now.getTime() + keyData.expiration_days * 24 * 60 * 60 * 1000);
        expirationDate = expiration.toISOString();
      } else {
        expirationDate = 'never'; // Free tier doesn't expire
      }

      const licenseInfo = {
        key_id: licenseKey,
        product_name: keyData.product_name,
        email: keyData.email,
        tier: keyData.tier,
        expiration_date: expirationDate,
        issued_at: new Date().toISOString(),
        valid: true
      };

      console.log(
        `[LicenseValidator] License validation successful: ${licenseKey} (${keyData.tier} tier)`
      );
      return { valid: true, data: licenseInfo };
    } catch (error) {
      console.error(`[LicenseValidator] License extraction failed: ${error.message}`);
      return { valid: false, data: { error: `License extraction error: ${error.message}` } };
    }
  }

  /**
   * Encrypt configuration data using AES-256-GCM
   * 
   * @param {object} configData - Configuration object to encrypt
   * @returns {Buffer} Encrypted data with IV and auth tag prepended
   */
  encryptConfig(configData) {
    try {
      const jsonData = JSON.stringify(configData);
      const iv = crypto.randomBytes(16);
      const algorithm = 'aes-256-gcm';

      // Derive key from device ID
      const salt = Buffer.from('winutil_alternative_2026');
      const key = crypto.pbkdf2Sync(this.deviceId, salt, 100000, 32, 'sha256');

      const cipher = crypto.createCipheriv(algorithm, key, iv);
      let encrypted = cipher.update(jsonData, 'utf8', 'hex');
      encrypted += cipher.final('hex');

      const authTag = cipher.getAuthTag();

      // Format: IV (16 bytes) + authTag (16 bytes) + encrypted data
      const result = Buffer.concat([iv, authTag, Buffer.from(encrypted, 'hex')]);

      console.log('[LicenseValidator] Configuration encrypted successfully');
      return result;
    } catch (error) {
      console.error(`[LicenseValidator] Encryption failed: ${error.message}`);
      throw error;
    }
  }

  /**
   * Decrypt configuration data using AES-256-GCM
   * 
   * @param {Buffer} encryptedData - Encrypted data with IV and auth tag prepended
   * @returns {object|null} Decrypted configuration or null if failed
   */
  decryptConfig(encryptedData) {
    try {
      const algorithm = 'aes-256-gcm';

      // Extract IV and authTag
      const iv = encryptedData.slice(0, 16);
      const authTag = encryptedData.slice(16, 32);
      const encrypted = encryptedData.slice(32).toString('hex');

      // Derive key from device ID
      const salt = Buffer.from('winutil_alternative_2026');
      const key = crypto.pbkdf2Sync(this.deviceId, salt, 100000, 32, 'sha256');

      const decipher = crypto.createDecipheriv(algorithm, key, iv);
      decipher.setAuthTag(authTag);

      let decrypted = decipher.update(encrypted, 'hex', 'utf8');
      decrypted += decipher.final('utf8');

      const configData = JSON.parse(decrypted);

      console.log('[LicenseValidator] Configuration decrypted successfully');
      return configData;
    } catch (error) {
      console.error(`[LicenseValidator] Decryption failed: ${error.message}`);
      return null;
    }
  }

  /**
   * Activate license key and store in encrypted workspace
   * 
   * @param {string} licenseKey - License key to activate
   * @returns {object} { success: boolean, response: object }
   */
  activateLicense(licenseKey) {
    // Validate license
    const validationResult = this.validateLicense(licenseKey);
    if (!validationResult.valid) {
      console.warn(`[LicenseValidator] License activation failed: ${validationResult.data.error}`);
      return { success: false, response: validationResult.data };
    }

    try {
      const licenseInfo = validationResult.data;

      // Create activation config
      const activationConfig = {
        is_activated: true,
        license_key_id: licenseInfo.key_id,
        activation_timestamp: new Date().toISOString(),
        expiration_date: licenseInfo.expiration_date,
        tier: licenseInfo.tier,
        device_id: this.deviceId,
        version: '1.0'
      };

      // Encrypt and save
      const encryptedData = this.encryptConfig(activationConfig);
      fs.writeFileSync(this.ENCRYPTED_CONFIG_FILE, encryptedData, { mode: 0o600 });

      console.log(
        `[LicenseValidator] License activated successfully: ${licenseInfo.tier} tier`
      );
      return {
        success: true,
        response: {
          activated: true,
          message: `License activated successfully (${licenseInfo.tier} tier)`,
          expiration_date: licenseInfo.expiration_date
        }
      };
    } catch (error) {
      console.error(`[LicenseValidator] Activation storage failed: ${error.message}`);
      return { success: false, response: { error: `Activation failed: ${error.message}` } };
    }
  }

  /**
   * Read activation status from encrypted workspace storage
   * 
   * @returns {object} { isActive: boolean, config: object|null }
   */
  readActivationStatus() {
    if (!fs.existsSync(this.ENCRYPTED_CONFIG_FILE)) {
      console.log('[LicenseValidator] No activation config found');
      return { isActive: false, config: null };
    }

    try {
      const encryptedData = fs.readFileSync(this.ENCRYPTED_CONFIG_FILE);
      const config = this.decryptConfig(encryptedData);

      if (!config) {
        console.warn('[LicenseValidator] Failed to decrypt activation config');
        return { isActive: false, config: null };
      }

      // Verify device ID match
      if (config.device_id !== this.deviceId) {
        console.warn(
          '[LicenseValidator] Device ID mismatch - license may be invalid on this device'
        );
        return { isActive: false, config };
      }

      // Check expiration
      if (config.expiration_date !== 'never') {
        const expiration = new Date(config.expiration_date);
        if (new Date() > expiration) {
          console.warn('[LicenseValidator] License has expired');
          return { isActive: false, config };
        }
      }

      console.log(`[LicenseValidator] Activation status verified: ${config.tier} tier`);
      return { isActive: config.is_activated || false, config };
    } catch (error) {
      console.error(`[LicenseValidator] Failed to read activation status: ${error.message}`);
      return { isActive: false, config: null };
    }
  }

  /**
   * Revoke/deactivate the current license
   * 
   * @returns {object} { success: boolean, message: string }
   */
  revokeLicense() {
    try {
      if (fs.existsSync(this.ENCRYPTED_CONFIG_FILE)) {
        fs.unlinkSync(this.ENCRYPTED_CONFIG_FILE);
        console.log('[LicenseValidator] License revoked successfully');
        return { success: true, message: 'License revoked successfully' };
      } else {
        console.log('[LicenseValidator] No active license to revoke');
        return { success: true, message: 'No active license found' };
      }
    } catch (error) {
      console.error(`[LicenseValidator] Revocation failed: ${error.message}`);
      return { success: false, message: `Revocation failed: ${error.message}` };
    }
  }

  /**
   * Get information about the currently activated license
   * 
   * @returns {object|null} License information or null if not activated
   */
  getLicenseInfo() {
    const { isActive, config } = this.readActivationStatus();
    return isActive ? config : null;
  }
}

// Export for use as module
module.exports = LicenseValidator;

// CLI interface for testing
if (require.main === module) {
  const args = process.argv.slice(2);
  const command = args[0];

  const validator = new LicenseValidator();

  switch (command) {
    case 'activate':
      if (!args[1]) {
        console.log('Usage: node license_validator.js activate <LICENSE_KEY>');
        process.exit(1);
      }
      const activateResult = validator.activateLicense(args[1]);
      console.log(JSON.stringify(activateResult.response, null, 2));
      process.exit(activateResult.success ? 0 : 1);

    case 'status':
      const statusResult = validator.readActivationStatus();
      console.log(
        JSON.stringify({ is_active: statusResult.isActive, config: statusResult.config }, null, 2)
      );
      process.exit(statusResult.isActive ? 0 : 1);

    case 'revoke':
      const revokeResult = validator.revokeLicense();
      console.log(revokeResult.message);
      process.exit(revokeResult.success ? 0 : 1);

    case 'validate':
      if (!args[1]) {
        console.log('Usage: node license_validator.js validate <LICENSE_KEY>');
        process.exit(1);
      }
      const validateResult = validator.validateLicenseKeyFormat(args[1]);
      console.log(JSON.stringify(validateResult, null, 2));
      process.exit(validateResult.valid ? 0 : 1);

    default:
      console.log(`
Winutil Alternative - License Validator CLI

Usage:
  node license_validator.js <command> [options]

Commands:
  activate <LICENSE_KEY>  Activate a license key
  status                  Check license activation status
  revoke                  Revoke the current license
  validate <LICENSE_KEY>  Validate license key format

Example license keys for testing:
  - LIC-2026-001-ALPHA (Pro tier, 365 days)
  - LIC-2026-002-BETA (Enterprise tier, 730 days)
  - LIC-2026-003-FREE (Free tier, unlimited)
      `);
      process.exit(0);
  }
}
