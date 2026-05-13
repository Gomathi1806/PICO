const crypto = require('crypto');

async function generateJwt({ apiKeyId, apiKeySecret, requestMethod, requestHost, requestPath }) {
  const ALGORITHM = 'ES256';
  const uri = requestMethod + ' ' + requestHost + requestPath;
  const payload = {
    iss: "cdp",
    nbf: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 120,
    sub: apiKeyId,
    uri,
  };

  const header = {
    alg: ALGORITHM,
    kid: apiKeyId,
    nonce: crypto.randomBytes(16).toString('hex'),
  };

  function base64url(str) {
    return Buffer.from(str)
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
  }

  const encodedHeader = base64url(JSON.stringify(header));
  const encodedPayload = base64url(JSON.stringify(payload));
  const signatureInput = `${encodedHeader}.${encodedPayload}`;

  const privateKey = crypto.createPrivateKey({
    key: apiKeySecret,
    format: 'pem',
    type: 'pkcs8',
  });

  const sign = crypto.createSign('SHA256');
  sign.update(signatureInput);
  sign.end();
  const signature = base64url(sign.sign(privateKey));

  return `${signatureInput}.${signature}`;
}

const id = "organizations/3903a67b-15dc-4481-92ad-3ec9a1064372/apiKeys/f8e5f564-38a2-4da8-a897-8e31644c1f29";
const secret = `-----BEGIN EC PRIVATE KEY-----
MHcCAQEEIG3XWCG7y+KOMtcG0dGgNgTIYDY2W75R8uO/N+Jb3FoOoAoGCCqGSM49
AwEHoUQDQgAE7hGFDnFTn9RsaUq3xu24PEQ3Yb2wO+eJ8lUr8Mof+XPEwNO+/Xr3
kb4+rZEckfcidwzDdRw4EQd6Ev0E8HQL1A==
-----END EC PRIVATE KEY-----`;

async function main() {
  try {
    const jwt = await generateJwt({
      apiKeyId: id,
      apiKeySecret: secret,
      requestMethod: 'GET',
      requestHost: 'api.cdp.coinbase.com',
      requestPath: '/platform/v2/x402/supported',
    });
    console.log("JWT:", jwt);

    const res = await fetch("https://api.cdp.coinbase.com/platform/v2/x402/supported", {
      headers: {
        Authorization: `Bearer ${jwt}`
      }
    });

    console.log("Status:", res.status, res.statusText);
    const text = await res.text();
    console.log("Body:", text);
  } catch (e) {
    console.error("Error:", e);
  }
}

main();
