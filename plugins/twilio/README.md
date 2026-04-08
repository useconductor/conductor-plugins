# Twilio Plugin

Send SMS, make calls, and manage phone numbers via Twilio from Conductor.

## Setup

1. Log in to the [Twilio Console](https://console.twilio.com) and find your **Account SID** and **Auth Token** on the dashboard.
2. Configure the plugin:

```bash
conductor config set twilio account_sid YOUR_ACCOUNT_SID
conductor config set twilio auth_token YOUR_AUTH_TOKEN
```

## Available Tools

| Tool | Description |
|------|-------------|
| `twilio_send_sms` | Send an SMS message |
| `twilio_send_mms` | Send an MMS with media |
| `twilio_make_call` | Initiate an outbound call |
| `twilio_list_messages` | List recent messages |
| `twilio_lookup_number` | Look up a phone number |
| `twilio_account_balance` | Check account balance |
