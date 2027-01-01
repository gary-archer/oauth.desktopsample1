import {
    type AuthorizationRequestResponse,
    AuthorizationServiceConfiguration,
    BaseTokenRequestHandler,
    GRANT_TYPE_AUTHORIZATION_CODE,
    GRANT_TYPE_REFRESH_TOKEN,
    TokenRequest,
    type TokenRequestJson} from '@openid/appauth';
import EventEmitter from 'node:events';
import {ErrorCodes} from '../../shared/errors/errorCodes';
import {ErrorFactory} from '../../shared/errors/errorFactory';
import type {OAuthConfiguration} from '../configuration/oauthConfiguration';
import {HttpProxy} from '../utilities/httpProxy';
import type {OAuthService} from './oauthService';
import {CustomRequestor} from './customRequestor';
import {LoginRequestHandler} from './loginRequestHandler';
import {LoginState} from './loginState';
import {LoopbackWebServer} from './loopbackWebServer';
import type {TokenData} from './tokenData';

/*
 * The entry point class for login and token requests
 */
export class OAuthServiceImpl implements OAuthService {

    private readonly configuration: OAuthConfiguration;
    private readonly customRequestor: CustomRequestor;
    private readonly loginState: LoginState;
    private readonly eventEmitter: EventEmitter;
    private tokens: TokenData | null;
    private metadata: AuthorizationServiceConfiguration | null;

    public constructor(configuration: OAuthConfiguration, httpProxy: HttpProxy) {

        this.configuration = configuration;
        this.customRequestor = new CustomRequestor(httpProxy);
        this.metadata = null;
        this.tokens = null;
        this.loginState = new LoginState();
        this.eventEmitter = new EventEmitter();
        this.setupCallbacks();
    }

    /*
     * The user is logged in if there are valid tokens
     */
    public isLoggedIn(): boolean {
        return !!this.tokens;
    }

    /*
     * Return the URL to the userinfo endpoint when requested
     */
    public async getUserInfoEndpoint(): Promise<string | null> {
        await this.loadMetadata();
        return this.metadata?.userInfoEndpoint || null;
    }

    /*
     * Try to get an existing access token
     */
    public async getAccessToken(): Promise<string | null> {

        if (this.tokens && this.tokens.accessToken) {
            return this.tokens.accessToken;
        }

        return null;
    }

    /*
     * Try to refresh an access token
     */
    public async refreshAccessToken(): Promise<string | null> {

        // Try to use the refresh token to get a new access token
        if (this.tokens && this.tokens.refreshToken) {

            // Do the work
            await this.performTokenRefresh();

            // Return the new token on success
            if (this.tokens && this.tokens.accessToken) {
                return this.tokens.accessToken;
            }
        }

        return null;
    }

    /*
     * Do the login work
     */
    public async login(): Promise<void> {

        const result = await this.startLogin();
        if (result.error) {
            throw ErrorFactory.fromLoginResponseOperation(result.error);
        }

        await this.endLogin(result);
    }

    /*
     * The first desktop sample just does a basic logoutby clearing tokens from memory
     */
    public logout(): void {
        this.clearLoginState();
    }

    /*
     * Allow the login state to be cleared when required
     */
    public clearLoginState(): void {
        this.tokens = null;
    }

    /*
     * This method is for testing only, to make the access token fail and act like it has expired
     * The corrupted access token will be sent to the API but rejected
     */
    public expireAccessToken(): void {

        if (this.tokens && this.tokens.accessToken) {
            this.tokens.accessToken = `x${this.tokens.accessToken}`;
        }
    }

    /*
     * This method is for testing only, to make the refresh token fail and act like it has expired
     * The corrupted refresh token will be sent to the authorization server but rejected
     */
    public expireRefreshToken(): void {

        if (this.tokens && this.tokens.refreshToken) {
            this.tokens.refreshToken = `x${this.tokens.refreshToken}`;
            this.tokens.accessToken = `x${this.tokens.accessToken}`;
        }
    }

    /*
     * A helper method to try to load metadata if required
     */
    private async loadMetadata() {

        if (!this.metadata) {
            this.metadata = await AuthorizationServiceConfiguration.fetchFromIssuer(
                this.configuration.authority,
                this.customRequestor);
        }
    }

    /*
     * Do the work of starting a login redirect
     */
    private async startLogin(): Promise<AuthorizationRequestResponse> {

        try {

            // Get a port to listen on and then start the loopback web server
            const server = new LoopbackWebServer(this.configuration, this.eventEmitter);
            const runtimePort = await server.start();
            const host = this.configuration.loopbackHostname;
            const redirectUri = `http://${host}:${runtimePort}${this.configuration.redirectPath}`;

            // Download metadata from the authorization server if required
            await this.loadMetadata();

            // Run a login on the system browser and get the result
            const handler = new LoginRequestHandler(
                this.configuration,
                this.metadata!,
                this.loginState,
                this.eventEmitter);
            return await handler.execute(redirectUri);

        } catch (e: any) {

            // Do error translation if required
            throw ErrorFactory.fromLoginRequestOperation(e, ErrorCodes.loginRequestFailed);
        }
    }

    /*
     * Swap the authorization code for a refresh token and access token
     */
    private async endLogin(result: AuthorizationRequestResponse): Promise<void> {

        try {

            // Create the token request including the PKCE code verifier
            const requestJson: TokenRequestJson = {
                grant_type: GRANT_TYPE_AUTHORIZATION_CODE,
                code: result.response!.code,
                redirect_uri: result.request.redirectUri,
                client_id: this.configuration.clientId,
                extras: {
                    code_verifier: result.request.internal!['code_verifier'],
                },
            };

            // Add the resource parameter if required
            if (this.configuration.resource) {
                requestJson.extras!.resource = this.configuration.resource;
            }

            const tokenRequest = new TokenRequest(requestJson);

            // Execute the request to swap the code for tokens
            const tokenRequestHandler = new BaseTokenRequestHandler(this.customRequestor);

            // Perform the authorization code grant exchange
            const tokenResponse = await tokenRequestHandler.performTokenRequest(this.metadata!, tokenRequest);

            // Set values from the response
            const newTokenData = {
                accessToken: tokenResponse.accessToken,
                refreshToken: tokenResponse.refreshToken ? tokenResponse.refreshToken : null,
                idToken: tokenResponse.idToken ? tokenResponse.idToken : null,
            };

            // Update tokens in memory
            this.tokens = newTokenData;

        } catch (e: any) {

            throw ErrorFactory.fromTokenError(e, ErrorCodes.authorizationCodeGrantFailed);
        }
    }

    /*
     * Do the work of the token refresh
     */
    private async performTokenRefresh(): Promise<void> {

        try {

            // Download metadata from the authorization server if required
            await this.loadMetadata();

            // Create the token request
            const requestJson = {
                grant_type: GRANT_TYPE_REFRESH_TOKEN,
                client_id: this.configuration.clientId,
                refresh_token: this.tokens!.refreshToken!,
                redirect_uri: '',
            };
            const tokenRequest = new TokenRequest(requestJson);

            // Execute the request to send the refresh token and get new tokens
            const tokenRequestHandler = new BaseTokenRequestHandler(this.customRequestor);
            const tokenResponse = await tokenRequestHandler.performTokenRequest(this.metadata!, tokenRequest);

            // Set values from the response, which may include a new rolling refresh token
            const newTokenData = {
                accessToken: tokenResponse.accessToken,
                refreshToken: tokenResponse.refreshToken ? tokenResponse.refreshToken : null,
                idToken: tokenResponse.idToken ? tokenResponse.idToken : null,
            };

            // Maintain existing details if required
            if (!newTokenData.refreshToken) {
                newTokenData.refreshToken = this.tokens!.refreshToken;
            }
            if (!newTokenData.idToken) {
                newTokenData.idToken = this.tokens!.idToken;
            }

            // Update tokens in memory and secure storage
            this.tokens = newTokenData;

        } catch (e: any) {

            const error = ErrorFactory.fromException(e);
            if (error.getErrorCode() === ErrorCodes.refreshTokenExpired) {

                // Handle refresh token expired errors by clearing all token data
                this.clearLoginState();

            } else {

                // Report unexpected errors
                throw error;
            }
        }
    }

    /*
     * Ensure that the this parameter is available in async callbacks
     */
    private setupCallbacks() {
        this.endLogin = this.endLogin.bind(this);
    }
}
