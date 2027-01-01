# Initial OAuth Desktop App

[![Codacy Badge](https://api.codacy.com/project/badge/Grade/afd1a18c78db40ef9e53c26d4ada748c)](https://app.codacy.com/gh/gary-archer/oauth.desktopsample1?utm_source=github.com&utm_medium=referral&utm_content=gary-archer/oauth.desktopsample1&utm_campaign=Badge_Grade)

[![Known Vulnerabilities](https://snyk.io/test/github/gary-archer/oauth.desktopsample1/badge.svg?targetFile=package.json)](https://snyk.io/test/github/gary-archer/oauth.desktopsample1?targetFile=package.json)

## Overview

An initial cross-platform desktop app secured with OAuth and OpenID Connect:

- The app uses the AppAuth pattern to implement a code flow with PKCE.
- The app receives the login response using a loopback URI and an HTTP server.

## Views

The desktop app provides basic navigation between views, to render fictional investment resources.  
Its data is returned from an internet investments API that uses OAuth claims-based authorization.  
The app uses user attributes from both the OpenID Connect userinfo endpoint and its API.  

![Desktop App Views](./images/views.jpg)

## Local Development Quick Start

### Prerequisites

Your local computer must have the following tools:

- Node.js 26+

### Run the Code

Build and run the app with the following command:

```bash
./start.sh
```

Run a login in the system browser so that the app cannot access the user's credentials:  

![Desktop App Login](./images/login.jpg)

You can sign in using my AWS Cognito test account:

```text
- User: guestuser@example.com
- Password: GuestPassword1
```

## Programming Languages

- The desktop app uses Electron with vanilla TypeScript.

## Cloud Infrastructure

AWS S3 and Cloudfront provide HTTPS internet URLs for the following app resources:

- An external web page for the login redirect URI, for reliable response handling and password autofill.

## Further Information

- The [Initial Desktop App](https://github.com/gary-archer/oauth.blog/tree/master/public/posts/desktop-apps-overview.mdx) posts explain the setup and OAuth integration.
- The [Final React Desktop App](https://github.com/gary-archer/oauth.desktopsample.final) code sample adds some finishing touches to complete the app.
