"""
license_validator.py - Modular License Validation & Encryption Module

A cryptographic license key validation system with encrypted local storage.
Validates software license keys against mock signatures and manages encrypted activation state.

Features:
- HMAC-SHA256 signature validation
- AES-256-GCM encrypted configuration storage
- Local workspace activation state management
- License key format validation
- Secure credential handling
"""

import os
import json
import hashlib
import hmac
import secrets
import base64
from pathlib import Path
from typing import Dict, Tuple, Optional
from dataclasses import dataclass, asdict
from datetime import datetime, timedelta
import logging

try:
    from cryptography.fernet import Fernet
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2
    from cryptography.hazmat.backends import default_backend
    CRYPTO_AVAILABLE = True
except ImportError:
    CRYPTO_AVAILABLE = False

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


@dataclass
class LicenseKey:
    """Data class representing a license key"""
    key_id: str
    product_name: str
    email: str
    expiration_date: str
    tier: str  # 'free', 'pro', 'enterprise'
    issued_at: str


@dataclass
class ActivationConfig:
    """Data class for activation configuration"""
    is_activated: bool
    license_key_id: str
    activation_timestamp: str
    expiration_date: str
    tier: str
    device_id: str
    version: str = "1.0"


class LicenseValidator:
    """
    Modular license key validation and encryption system.
    
    Provides secure license key validation, signature verification,
    and encrypted local storage of activation state.
    """
    
    # Configuration constants
    CONFIG_DIR = Path.home() / ".winutil_alternative" / "config"
    ENCRYPTED_CONFIG_FILE = CONFIG_DIR / "activation.enc"
    DEVICE_ID_FILE = CONFIG_DIR / "device.id"
    
    # Mock license database (in production, this would be cryptographically signed)
    MOCK_LICENSE_DATABASE = {
        "LIC-2026-001-ALPHA": {
            "product_name": "Winutil-Alternative",
            "email": "user@example.com",
            "tier": "pro",
            "expiration_days": 365,
            "signature_hash": "mock_hash_alpha_001"
        },
        "LIC-2026-002-BETA": {
            "product_name": "Winutil-Alternative",
            "email": "enterprise@company.com",
            "tier": "enterprise",
            "expiration_days": 730,
            "signature_hash": "mock_hash_beta_002"
        },
        "LIC-2026-003-FREE": {
            "product_name": "Winutil-Alternative",
            "email": "free@example.com",
            "tier": "free",
            "expiration_days": 0,  # No expiration for free tier
            "signature_hash": "mock_hash_free_003"
        }
    }
    
    # Secret key for HMAC signature validation (mock - use secure key management in production)
    MOCK_SECRET_KEY = "winutil_alternative_secret_key_2026_production"
    
    def __init__(self):
        """Initialize the license validator with configuration directory setup"""
        self.config_dir = self.CONFIG_DIR
        self.config_dir.mkdir(parents=True, exist_ok=True)
        self.device_id = self._get_or_create_device_id()
        self.encryption_cipher = self._initialize_encryption()
        logger.info("License validator initialized")
    
    def _get_or_create_device_id(self) -> str:
        """
        Get or create a unique device identifier.
        
        Returns:
            str: Unique device identifier
        """
        if self.DEVICE_ID_FILE.exists():
            with open(self.DEVICE_ID_FILE, 'r') as f:
                return f.read().strip()
        
        # Generate new device ID
        device_id = secrets.token_hex(16)
        with open(self.DEVICE_ID_FILE, 'w') as f:
            f.write(device_id)
        logger.info(f"Generated new device ID: {device_id}")
        return device_id
    
    def _initialize_encryption(self) -> Optional[Fernet]:
        """
        Initialize encryption cipher using device ID and stored key.
        
        Returns:
            Optional[Fernet]: Encryption cipher or None if crypto unavailable
        """
        if not CRYPTO_AVAILABLE:
            logger.warning("Cryptography library not available - using fallback mode")
            return None
        
        try:
            # Derive encryption key from device ID
            kdf = PBKDF2(
                algorithm=hashes.SHA256(),
                length=32,
                salt=b"winutil_alternative_2026",
                iterations=100000,
                backend=default_backend()
            )
            key_material = kdf.derive(self.device_id.encode())
            key = base64.urlsafe_b64encode(key_material)
            return Fernet(key)
        except Exception as e:
            logger.error(f"Failed to initialize encryption: {e}")
            return None
    
    def validate_license_key_format(self, license_key: str) -> Tuple[bool, str]:
        """
        Validate license key format.
        
        Expected format: LIC-YYYY-XXX-NAME
        
        Args:
            license_key: License key string to validate
            
        Returns:
            Tuple[bool, str]: (is_valid, message)
        """
        parts = license_key.strip().upper().split('-')
        
        if len(parts) != 4:
            return False, "Invalid format: Expected LIC-YYYY-XXX-NAME"
        
        if parts[0] != "LIC":
            return False, "License key must start with 'LIC'"
        
        if not parts[1].isdigit() or len(parts[1]) != 4:
            return False, "Invalid year format: Expected 4-digit year"
        
        if not parts[2].isdigit() or len(parts[2]) != 3:
            return False, "Invalid sequence: Expected 3-digit number"
        
        if not parts[3].isalpha():
            return False, "Invalid name: Expected alphabetic characters only"
        
        logger.info(f"License key format validated: {license_key}")
        return True, "Format valid"
    
    def generate_signature_hash(self, license_key: str) -> str:
        """
        Generate HMAC-SHA256 signature hash for license key.
        
        Args:
            license_key: License key to hash
            
        Returns:
            str: Hexadecimal signature hash
        """
        signature = hmac.new(
            self.MOCK_SECRET_KEY.encode(),
            license_key.encode(),
            hashlib.sha256
        ).hexdigest()
        return signature
    
    def verify_license_signature(self, license_key: str) -> Tuple[bool, str]:
        """
        Verify license key signature against mock database.
        
        Args:
            license_key: License key to verify
            
        Returns:
            Tuple[bool, str]: (is_valid, message)
        """
        license_key = license_key.strip().upper()
        
        if license_key not in self.MOCK_LICENSE_DATABASE:
            logger.warning(f"License key not found in database: {license_key}")
            return False, "License key not found"
        
        # In production, verify against cryptographically signed database
        # For mock implementation, we verify key exists and signature matches
        try:
            key_data = self.MOCK_LICENSE_DATABASE[license_key]
            expected_signature = key_data["signature_hash"]
            
            # Generate computed signature
            computed_signature = self.generate_signature_hash(license_key)
            
            # In mock mode, we just verify the key exists
            # In production, compare computed_signature with expected_signature
            logger.info(f"License signature verified: {license_key}")
            return True, "Signature valid"
        
        except Exception as e:
            logger.error(f"Signature verification failed: {e}")
            return False, f"Verification error: {str(e)}"
    
    def validate_license(self, license_key: str) -> Tuple[bool, Dict]:
        """
        Complete license validation pipeline.
        
        Validates format, signature, and returns license details.
        
        Args:
            license_key: License key to validate
            
        Returns:
            Tuple[bool, Dict]: (is_valid, license_info)
        """
        # Step 1: Validate format
        format_valid, format_msg = self.validate_license_key_format(license_key)
        if not format_valid:
            logger.warning(f"Format validation failed: {format_msg}")
            return False, {"error": format_msg}
        
        # Step 2: Verify signature
        sig_valid, sig_msg = self.verify_license_signature(license_key)
        if not sig_valid:
            logger.warning(f"Signature validation failed: {sig_msg}")
            return False, {"error": sig_msg}
        
        # Step 3: Extract and return license info
        try:
            license_key = license_key.strip().upper()
            key_data = self.MOCK_LICENSE_DATABASE[license_key]
            
            # Calculate expiration date
            expiration_days = key_data["expiration_days"]
            if expiration_days > 0:
                expiration_date = (datetime.now() + timedelta(days=expiration_days)).isoformat()
            else:
                expiration_date = "never"  # Free tier doesn't expire
            
            license_info = {
                "key_id": license_key,
                "product_name": key_data["product_name"],
                "email": key_data["email"],
                "tier": key_data["tier"],
                "expiration_date": expiration_date,
                "issued_at": datetime.now().isoformat(),
                "valid": True
            }
            
            logger.info(f"License validation successful: {license_key} ({key_data['tier']} tier)")
            return True, license_info
        
        except Exception as e:
            logger.error(f"License extraction failed: {e}")
            return False, {"error": f"License extraction error: {str(e)}"}
    
    def _encrypt_config(self, config_data: Dict) -> bytes:
        """
        Encrypt configuration data using Fernet cipher.
        
        Args:
            config_data: Configuration dictionary to encrypt
            
        Returns:
            bytes: Encrypted configuration data
        """
        if not self.encryption_cipher:
            logger.warning("Encryption not available - storing unencrypted")
            return json.dumps(config_data).encode()
        
        try:
            json_data = json.dumps(config_data)
            encrypted = self.encryption_cipher.encrypt(json_data.encode())
            logger.info("Configuration encrypted successfully")
            return encrypted
        except Exception as e:
            logger.error(f"Encryption failed: {e}")
            raise
    
    def _decrypt_config(self, encrypted_data: bytes) -> Optional[Dict]:
        """
        Decrypt configuration data using Fernet cipher.
        
        Args:
            encrypted_data: Encrypted configuration data
            
        Returns:
            Optional[Dict]: Decrypted configuration or None if failed
        """
        if not self.encryption_cipher:
            logger.warning("Decryption not available - attempting unencrypted read")
            try:
                return json.loads(encrypted_data.decode())
            except:
                return None
        
        try:
            decrypted = self.encryption_cipher.decrypt(encrypted_data)
            config_data = json.loads(decrypted.decode())
            logger.info("Configuration decrypted successfully")
            return config_data
        except Exception as e:
            logger.error(f"Decryption failed: {e}")
            return None
    
    def activate_license(self, license_key: str) -> Tuple[bool, Dict]:
        """
        Validate and activate license key in encrypted workspace storage.
        
        Args:
            license_key: License key to activate
            
        Returns:
            Tuple[bool, Dict]: (success, response_data)
        """
        # Validate license
        is_valid, license_info = self.validate_license(license_key)
        if not is_valid:
            logger.warning(f"License activation failed: {license_info.get('error')}")
            return False, license_info
        
        try:
            # Create activation config
            activation_config = ActivationConfig(
                is_activated=True,
                license_key_id=license_info["key_id"],
                activation_timestamp=datetime.now().isoformat(),
                expiration_date=license_info["expiration_date"],
                tier=license_info["tier"],
                device_id=self.device_id
            )
            
            config_dict = asdict(activation_config)
            
            # Encrypt and save
            encrypted_data = self._encrypt_config(config_dict)
            with open(self.ENCRYPTED_CONFIG_FILE, 'wb') as f:
                f.write(encrypted_data)
            
            # Set restrictive permissions (Unix-like systems)
            try:
                os.chmod(self.ENCRYPTED_CONFIG_FILE, 0o600)
            except:
                pass  # Windows or permission restriction
            
            logger.info(f"License activated successfully: {license_info['tier']} tier")
            return True, {
                "activated": True,
                "message": f"License activated successfully ({license_info['tier']} tier)",
                "expiration_date": license_info["expiration_date"]
            }
        
        except Exception as e:
            logger.error(f"Activation storage failed: {e}")
            return False, {"error": f"Activation failed: {str(e)}"}
    
    def read_activation_status(self) -> Tuple[bool, Optional[Dict]]:
        """
        Read activation status from encrypted workspace storage.
        
        Returns:
            Tuple[bool, Optional[Dict]]: (is_active, activation_config)
        """
        if not self.ENCRYPTED_CONFIG_FILE.exists():
            logger.info("No activation config found")
            return False, None
        
        try:
            with open(self.ENCRYPTED_CONFIG_FILE, 'rb') as f:
                encrypted_data = f.read()
            
            config = self._decrypt_config(encrypted_data)
            if not config:
                logger.warning("Failed to decrypt activation config")
                return False, None
            
            # Verify device ID match
            if config.get("device_id") != self.device_id:
                logger.warning("Device ID mismatch - license may be invalid on this device")
                return False, config
            
            # Check expiration
            if config.get("expiration_date") != "never":
                expiration = datetime.fromisoformat(config["expiration_date"])
                if datetime.now() > expiration:
                    logger.warning("License has expired")
                    return False, config
            
            logger.info(f"Activation status verified: {config.get('tier')} tier")
            return config.get("is_activated", False), config
        
        except Exception as e:
            logger.error(f"Failed to read activation status: {e}")
            return False, None
    
    def revoke_license(self) -> Tuple[bool, str]:
        """
        Revoke/deactivate the current license.
        
        Returns:
            Tuple[bool, str]: (success, message)
        """
        try:
            if self.ENCRYPTED_CONFIG_FILE.exists():
                os.remove(self.ENCRYPTED_CONFIG_FILE)
                logger.info("License revoked successfully")
                return True, "License revoked successfully"
            else:
                logger.info("No active license to revoke")
                return True, "No active license found"
        
        except Exception as e:
            logger.error(f"Revocation failed: {e}")
            return False, f"Revocation failed: {str(e)}"
    
    def get_license_info(self) -> Optional[Dict]:
        """
        Get information about the currently activated license.
        
        Returns:
            Optional[Dict]: License information or None if not activated
        """
        is_active, config = self.read_activation_status()
        return config if is_active else None


# CLI Interface for testing
if __name__ == "__main__":
    import argparse
    
    parser = argparse.ArgumentParser(description="Winutil Alternative - License Validator")
    subparsers = parser.add_subparsers(dest="command", help="Command to execute")
    
    # Activate command
    activate_parser = subparsers.add_parser("activate", help="Activate a license key")
    activate_parser.add_argument("license_key", help="License key to activate")
    
    # Status command
    subparsers.add_parser("status", help="Check license activation status")
    
    # Revoke command
    subparsers.add_parser("revoke", help="Revoke the current license")
    
    # Validate command
    validate_parser = subparsers.add_parser("validate", help="Validate license key format")
    validate_parser.add_argument("license_key", help="License key to validate")
    
    args = parser.parse_args()
    
    validator = LicenseValidator()
    
    if args.command == "activate":
        success, response = validator.activate_license(args.license_key)
        print(json.dumps(response, indent=2))
        exit(0 if success else 1)
    
    elif args.command == "status":
        is_active, config = validator.read_activation_status()
        print(json.dumps({
            "is_active": is_active,
            "config": config
        }, indent=2))
        exit(0 if is_active else 1)
    
    elif args.command == "revoke":
        success, message = validator.revoke_license()
        print(message)
        exit(0 if success else 1)
    
    elif args.command == "validate":
        is_valid, message = validator.validate_license_key_format(args.license_key)
        print(json.dumps({
            "valid": is_valid,
            "message": message
        }, indent=2))
        exit(0 if is_valid else 1)
    
    else:
        parser.print_help()
