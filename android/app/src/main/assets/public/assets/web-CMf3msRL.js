import { A as reload, B as signInWithEmailLink, C as inMemoryPersistence, D as linkWithPhoneNumber, E as linkWithCredential, F as setPersistence, G as updateEmail, H as signInWithPopup, I as signInAnonymously, J as verifyBeforeUpdateEmail, K as updatePassword, L as signInWithCredential, M as sendEmailVerification, N as sendPasswordResetEmail, O as linkWithPopup, P as sendSignInLinkToEmail, R as signInWithCustomToken, S as getRedirectResult, T as isSignInWithEmailLink, U as signInWithRedirect, V as signInWithPhoneNumber, W as unlink, Y as getApp, _ as createUserWithEmailAndPassword, a as GithubAuthProvider, b as getAdditionalUserInfo, c as OAuthProvider, d as TwitterAuthProvider, f as applyActionCode, g as connectAuthEmulator, h as confirmPasswordReset, i as FacebookAuthProvider, j as revokeAccessToken, k as linkWithRedirect, l as PhoneAuthProvider, m as browserSessionPersistence, n as ProviderId, o as GoogleAuthProvider, p as browserLocalPersistence, q as updateProfile, r as EmailAuthProvider, s as OAuthCredential, t as Persistence, tt as WebPlugin, u as RecaptchaVerifier, v as deleteUser, w as indexedDBLocalPersistence, x as getAuth, y as fetchSignInMethodsForEmail, z as signInWithEmailAndPassword } from "./index-qa4D9IpK.js";
// node_modules/@capacitor-firebase/authentication/dist/esm/web.js
var FirebaseAuthenticationWeb = class FirebaseAuthenticationWeb extends WebPlugin {
	constructor() {
		super();
		this.lastConfirmationResult = /* @__PURE__ */ new Map();
		const auth = getAuth();
		auth.onAuthStateChanged((user) => this.handleAuthStateChange(user));
		auth.onIdTokenChanged((user) => void this.handleIdTokenChange(user));
	}
	async applyActionCode(options) {
		const auth = await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName);
		return applyActionCode(auth, options.oobCode);
	}
	async createUserWithEmailAndPassword(options) {
		const auth = await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName);
		const userCredential = await createUserWithEmailAndPassword(auth, options.email, options.password);
		return this.createSignInResult(userCredential, null);
	}
	async confirmPasswordReset(options) {
		const auth = await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName);
		return confirmPasswordReset(auth, options.oobCode, options.newPassword);
	}
	async confirmVerificationCode(options) {
		const { verificationCode, verificationId } = options;
		if (!verificationId) throw new Error(FirebaseAuthenticationWeb.ERROR_VERIFICATION_ID_MISSING);
		if (!verificationCode) throw new Error(FirebaseAuthenticationWeb.ERROR_VERIFICATION_CODE_MISSING);
		const confirmationResult = this.lastConfirmationResult.get(verificationId);
		if (!confirmationResult) {
			const credential = PhoneAuthProvider.credential(verificationId, verificationCode);
			const userCredential = await signInWithCredential(getAuth(), credential);
			return this.createSignInResult(userCredential, null);
		}
		const userCredential = await confirmationResult.confirm(verificationCode);
		return this.createSignInResult(userCredential, null);
	}
	async deleteUser(options) {
		const currentUser = (await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName)).currentUser;
		if (!currentUser) throw new Error(FirebaseAuthenticationWeb.ERROR_NO_USER_SIGNED_IN);
		return deleteUser(currentUser);
	}
	async fetchSignInMethodsForEmail(options) {
		const auth = await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName);
		return { signInMethods: await fetchSignInMethodsForEmail(auth, options.email) };
	}
	async getPendingAuthResult() {
		throw this.unimplemented("Not implemented on web.");
	}
	async getCurrentUser(options) {
		const auth = await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName);
		return { user: this.createUserResult(auth.currentUser) };
	}
	async getIdToken(options) {
		const auth = await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName);
		if (!auth.currentUser) throw new Error(FirebaseAuthenticationWeb.ERROR_NO_USER_SIGNED_IN);
		return { token: await auth.currentUser.getIdToken(options === null || options === void 0 ? void 0 : options.forceRefresh) || "" };
	}
	async getIdTokenResult(options) {
		const auth = await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName);
		if (!auth.currentUser) throw new Error(FirebaseAuthenticationWeb.ERROR_NO_USER_SIGNED_IN);
		const idTokenResult = await auth.currentUser.getIdTokenResult(options === null || options === void 0 ? void 0 : options.forceRefresh);
		return Object.assign(Object.assign({}, idTokenResult), {
			authTime: Date.parse(idTokenResult.authTime),
			expirationTime: Date.parse(idTokenResult.expirationTime),
			issuedAtTime: Date.parse(idTokenResult.issuedAtTime)
		});
	}
	async getRedirectResult() {
		const auth = getAuth();
		const userCredential = await getRedirectResult(auth);
		const authCredential = userCredential ? OAuthProvider.credentialFromResult(userCredential) : null;
		return this.createSignInResult(userCredential, authCredential);
	}
	async getTenantId(options) {
		return { tenantId: (await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName)).tenantId };
	}
	async isSignInWithEmailLink(options) {
		const auth = getAuth();
		return { isSignInWithEmailLink: isSignInWithEmailLink(auth, options.emailLink) };
	}
	async linkWithApple(options) {
		const provider = new OAuthProvider(ProviderId.APPLE);
		this.applySignInOptions(options || {}, provider);
		const userCredential = await this.linkCurrentUserWithPopupOrRedirect(provider, options === null || options === void 0 ? void 0 : options.mode);
		const authCredential = OAuthProvider.credentialFromResult(userCredential);
		return this.createSignInResult(userCredential, authCredential);
	}
	async linkWithEmailAndPassword(options) {
		const authCredential = EmailAuthProvider.credential(options.email, options.password);
		const auth = await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName);
		const userCredential = await this.linkCurrentUserWithCredential(auth, authCredential);
		return this.createSignInResult(userCredential, authCredential);
	}
	async linkWithEmailLink(options) {
		const authCredential = EmailAuthProvider.credentialWithLink(options.email, options.emailLink);
		const auth = await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName);
		const userCredential = await this.linkCurrentUserWithCredential(auth, authCredential);
		return this.createSignInResult(userCredential, authCredential);
	}
	async linkWithFacebook(options) {
		const provider = new FacebookAuthProvider();
		this.applySignInOptions(options || {}, provider);
		const userCredential = await this.linkCurrentUserWithPopupOrRedirect(provider, options === null || options === void 0 ? void 0 : options.mode);
		const authCredential = FacebookAuthProvider.credentialFromResult(userCredential);
		return this.createSignInResult(userCredential, authCredential);
	}
	async linkWithGameCenter() {
		throw this.unimplemented("Not implemented on web.");
	}
	async linkWithGithub(options) {
		const provider = new GithubAuthProvider();
		this.applySignInOptions(options || {}, provider);
		const userCredential = await this.linkCurrentUserWithPopupOrRedirect(provider, options === null || options === void 0 ? void 0 : options.mode);
		const authCredential = GithubAuthProvider.credentialFromResult(userCredential);
		return this.createSignInResult(userCredential, authCredential);
	}
	async linkWithGoogle(options) {
		const provider = new GoogleAuthProvider();
		this.applySignInOptions(options || {}, provider);
		const userCredential = await this.linkCurrentUserWithPopupOrRedirect(provider, options === null || options === void 0 ? void 0 : options.mode);
		const authCredential = GoogleAuthProvider.credentialFromResult(userCredential);
		return this.createSignInResult(userCredential, authCredential);
	}
	async linkWithMicrosoft(options) {
		const provider = new OAuthProvider(ProviderId.MICROSOFT);
		this.applySignInOptions(options || {}, provider);
		const userCredential = await this.linkCurrentUserWithPopupOrRedirect(provider, options === null || options === void 0 ? void 0 : options.mode);
		const authCredential = OAuthProvider.credentialFromResult(userCredential);
		return this.createSignInResult(userCredential, authCredential);
	}
	async linkWithOpenIdConnect(options) {
		const provider = new OAuthProvider(options.providerId);
		this.applySignInOptions(options, provider);
		const userCredential = await this.linkCurrentUserWithPopupOrRedirect(provider, options.mode);
		const authCredential = OAuthProvider.credentialFromResult(userCredential);
		return this.createSignInResult(userCredential, authCredential);
	}
	async linkWithPhoneNumber(options) {
		const currentUser = getAuth().currentUser;
		if (!currentUser) throw new Error(FirebaseAuthenticationWeb.ERROR_NO_USER_SIGNED_IN);
		if (!options.phoneNumber) throw new Error(FirebaseAuthenticationWeb.ERROR_PHONE_NUMBER_MISSING);
		if (!options.recaptchaVerifier || !(options.recaptchaVerifier instanceof RecaptchaVerifier)) throw new Error(FirebaseAuthenticationWeb.ERROR_RECAPTCHA_VERIFIER_MISSING);
		try {
			const confirmationResult = await linkWithPhoneNumber(currentUser, options.phoneNumber, options.recaptchaVerifier);
			const { verificationId } = confirmationResult;
			this.lastConfirmationResult.set(verificationId, confirmationResult);
			const event = { verificationId };
			this.notifyListeners(FirebaseAuthenticationWeb.PHONE_CODE_SENT_EVENT, event);
		} catch (error) {
			const event = {
				message: this.getErrorMessage(error),
				code: this.getErrorCode(error)
			};
			this.notifyListeners(FirebaseAuthenticationWeb.PHONE_VERIFICATION_FAILED_EVENT, event);
		}
	}
	async linkWithPlayGames() {
		throw this.unimplemented("Not implemented on web.");
	}
	async linkWithTwitter(options) {
		const provider = new TwitterAuthProvider();
		this.applySignInOptions(options || {}, provider);
		const userCredential = await this.linkCurrentUserWithPopupOrRedirect(provider, options === null || options === void 0 ? void 0 : options.mode);
		const authCredential = TwitterAuthProvider.credentialFromResult(userCredential);
		return this.createSignInResult(userCredential, authCredential);
	}
	async linkWithYahoo(options) {
		const provider = new OAuthProvider(ProviderId.YAHOO);
		this.applySignInOptions(options || {}, provider);
		const userCredential = await this.linkCurrentUserWithPopupOrRedirect(provider, options === null || options === void 0 ? void 0 : options.mode);
		const authCredential = OAuthProvider.credentialFromResult(userCredential);
		return this.createSignInResult(userCredential, authCredential);
	}
	async reload(options) {
		const currentUser = (await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName)).currentUser;
		if (!currentUser) throw new Error(FirebaseAuthenticationWeb.ERROR_NO_USER_SIGNED_IN);
		return reload(currentUser);
	}
	async revokeAccessToken(options) {
		const auth = await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName);
		return revokeAccessToken(auth, options.token);
	}
	async sendEmailVerification(options) {
		const currentUser = (await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName)).currentUser;
		if (!currentUser) throw new Error(FirebaseAuthenticationWeb.ERROR_NO_USER_SIGNED_IN);
		return sendEmailVerification(currentUser, options === null || options === void 0 ? void 0 : options.actionCodeSettings);
	}
	async sendPasswordResetEmail(options) {
		const auth = await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName);
		return sendPasswordResetEmail(auth, options.email, options.actionCodeSettings);
	}
	async sendSignInLinkToEmail(options) {
		const auth = await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName);
		return sendSignInLinkToEmail(auth, options.email, options.actionCodeSettings);
	}
	async setLanguageCode(options) {
		const auth = await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName);
		auth.languageCode = options.languageCode;
	}
	async setPersistence(options) {
		const auth = await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName);
		switch (options.persistence) {
			case Persistence.BrowserLocal:
				await setPersistence(auth, browserLocalPersistence);
				break;
			case Persistence.BrowserSession:
				await setPersistence(auth, browserSessionPersistence);
				break;
			case Persistence.IndexedDbLocal:
				await setPersistence(auth, indexedDBLocalPersistence);
				break;
			case Persistence.InMemory: await setPersistence(auth, inMemoryPersistence);
		}
	}
	async setTenantId(options) {
		const auth = await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName);
		auth.tenantId = options.tenantId;
	}
	async signInAnonymously(options) {
		const auth = await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName);
		const userCredential = await signInAnonymously(auth);
		return this.createSignInResult(userCredential, null);
	}
	async signInWithApple(options) {
		const provider = new OAuthProvider(ProviderId.APPLE);
		this.applySignInOptions(options || {}, provider);
		const userCredential = await this.signInWithPopupOrRedirect(provider, options === null || options === void 0 ? void 0 : options.mode);
		const authCredential = OAuthProvider.credentialFromResult(userCredential);
		return this.createSignInResult(userCredential, authCredential);
	}
	async signInWithCustomToken(options) {
		const auth = await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName);
		const userCredential = await signInWithCustomToken(auth, options.token);
		return this.createSignInResult(userCredential, null);
	}
	async signInWithEmailAndPassword(options) {
		const auth = await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName);
		const userCredential = await signInWithEmailAndPassword(auth, options.email, options.password);
		return this.createSignInResult(userCredential, null);
	}
	async signInWithEmailLink(options) {
		const auth = await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName);
		const userCredential = await signInWithEmailLink(auth, options.email, options.emailLink);
		return this.createSignInResult(userCredential, null);
	}
	async signInWithFacebook(options) {
		const provider = new FacebookAuthProvider();
		this.applySignInOptions(options || {}, provider);
		const userCredential = await this.signInWithPopupOrRedirect(provider, options === null || options === void 0 ? void 0 : options.mode);
		const authCredential = FacebookAuthProvider.credentialFromResult(userCredential);
		return this.createSignInResult(userCredential, authCredential);
	}
	async signInWithGithub(options) {
		const provider = new GithubAuthProvider();
		this.applySignInOptions(options || {}, provider);
		const userCredential = await this.signInWithPopupOrRedirect(provider, options === null || options === void 0 ? void 0 : options.mode);
		const authCredential = GithubAuthProvider.credentialFromResult(userCredential);
		return this.createSignInResult(userCredential, authCredential);
	}
	async signInWithGoogle(options) {
		const provider = new GoogleAuthProvider();
		this.applySignInOptions(options || {}, provider);
		const userCredential = await this.signInWithPopupOrRedirect(provider, options === null || options === void 0 ? void 0 : options.mode);
		const authCredential = GoogleAuthProvider.credentialFromResult(userCredential);
		return this.createSignInResult(userCredential, authCredential);
	}
	async signInWithMicrosoft(options) {
		const provider = new OAuthProvider(ProviderId.MICROSOFT);
		this.applySignInOptions(options || {}, provider);
		const userCredential = await this.signInWithPopupOrRedirect(provider, options === null || options === void 0 ? void 0 : options.mode);
		const authCredential = OAuthProvider.credentialFromResult(userCredential);
		return this.createSignInResult(userCredential, authCredential);
	}
	async signInWithOpenIdConnect(options) {
		const provider = new OAuthProvider(options.providerId);
		this.applySignInOptions(options, provider);
		const userCredential = await this.signInWithPopupOrRedirect(provider, options.mode);
		const authCredential = OAuthProvider.credentialFromResult(userCredential);
		return this.createSignInResult(userCredential, authCredential);
	}
	async signInWithPhoneNumber(options) {
		if (!options.phoneNumber) throw new Error(FirebaseAuthenticationWeb.ERROR_PHONE_NUMBER_MISSING);
		if (!options.recaptchaVerifier || !(options.recaptchaVerifier instanceof RecaptchaVerifier)) throw new Error(FirebaseAuthenticationWeb.ERROR_RECAPTCHA_VERIFIER_MISSING);
		const auth = getAuth();
		try {
			const confirmationResult = await signInWithPhoneNumber(auth, options.phoneNumber, options.recaptchaVerifier);
			const { verificationId } = confirmationResult;
			this.lastConfirmationResult.set(verificationId, confirmationResult);
			const event = { verificationId };
			this.notifyListeners(FirebaseAuthenticationWeb.PHONE_CODE_SENT_EVENT, event);
		} catch (error) {
			const event = {
				message: this.getErrorMessage(error),
				code: this.getErrorCode(error)
			};
			this.notifyListeners(FirebaseAuthenticationWeb.PHONE_VERIFICATION_FAILED_EVENT, event);
		}
	}
	async signInWithPlayGames() {
		throw this.unimplemented("Not implemented on web.");
	}
	async signInWithGameCenter() {
		throw this.unimplemented("Not implemented on web.");
	}
	async signInWithTwitter(options) {
		const provider = new TwitterAuthProvider();
		this.applySignInOptions(options || {}, provider);
		const userCredential = await this.signInWithPopupOrRedirect(provider, options === null || options === void 0 ? void 0 : options.mode);
		const authCredential = TwitterAuthProvider.credentialFromResult(userCredential);
		return this.createSignInResult(userCredential, authCredential);
	}
	async signInWithYahoo(options) {
		const provider = new OAuthProvider(ProviderId.YAHOO);
		this.applySignInOptions(options || {}, provider);
		const userCredential = await this.signInWithPopupOrRedirect(provider, options === null || options === void 0 ? void 0 : options.mode);
		const authCredential = OAuthProvider.credentialFromResult(userCredential);
		return this.createSignInResult(userCredential, authCredential);
	}
	async signOut(options) {
		await (await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName)).signOut();
	}
	async unlink(options) {
		const auth = await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName);
		if (!auth.currentUser) throw new Error(FirebaseAuthenticationWeb.ERROR_NO_USER_SIGNED_IN);
		const user = await unlink(auth.currentUser, options.providerId);
		return { user: this.createUserResult(user) };
	}
	async updateEmail(options) {
		const currentUser = (await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName)).currentUser;
		if (!currentUser) throw new Error(FirebaseAuthenticationWeb.ERROR_NO_USER_SIGNED_IN);
		return updateEmail(currentUser, options.newEmail);
	}
	async updatePassword(options) {
		const currentUser = (await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName)).currentUser;
		if (!currentUser) throw new Error(FirebaseAuthenticationWeb.ERROR_NO_USER_SIGNED_IN);
		return updatePassword(currentUser, options.newPassword);
	}
	async updateProfile(options) {
		const currentUser = (await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName)).currentUser;
		if (!currentUser) throw new Error(FirebaseAuthenticationWeb.ERROR_NO_USER_SIGNED_IN);
		return updateProfile(currentUser, {
			displayName: options.displayName,
			photoURL: options.photoUrl
		});
	}
	async useAppLanguage(options) {
		(await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName)).useDeviceLanguage();
	}
	async useEmulator(options) {
		const auth = getAuth(getApp(options === null || options === void 0 ? void 0 : options.appName));
		const port = options.port || 9099;
		const scheme = options.scheme || "http";
		const connectOptions = options.disableWarnings === void 0 ? void 0 : { disableWarnings: options.disableWarnings };
		if (options.host.includes("://")) connectAuthEmulator(auth, `${options.host}:${port}`, connectOptions);
		else connectAuthEmulator(auth, `${scheme}://${options.host}:${port}`, connectOptions);
	}
	async verifyBeforeUpdateEmail(options) {
		const currentUser = (await this.getAuthInstance(options === null || options === void 0 ? void 0 : options.appName)).currentUser;
		if (!currentUser) throw new Error(FirebaseAuthenticationWeb.ERROR_NO_USER_SIGNED_IN);
		return verifyBeforeUpdateEmail(currentUser, options === null || options === void 0 ? void 0 : options.newEmail, options === null || options === void 0 ? void 0 : options.actionCodeSettings);
	}
	handleAuthStateChange(user) {
		const change = { user: this.createUserResult(user) };
		this.notifyListeners(FirebaseAuthenticationWeb.AUTH_STATE_CHANGE_EVENT, change, true);
	}
	async handleIdTokenChange(user) {
		if (!user) return;
		const result = { token: await user.getIdToken(false) };
		this.notifyListeners(FirebaseAuthenticationWeb.ID_TOKEN_CHANGE_EVENT, result, true);
	}
	applySignInOptions(options, provider) {
		if (options.customParameters) {
			const customParameters = {};
			options.customParameters.map((parameter) => {
				customParameters[parameter.key] = parameter.value;
			});
			provider.setCustomParameters(customParameters);
		}
		if (options.scopes) for (const scope of options.scopes) provider.addScope(scope);
	}
	signInWithPopupOrRedirect(provider, mode) {
		const auth = getAuth();
		if (mode === "redirect") return signInWithRedirect(auth, provider);
		else return signInWithPopup(auth, provider);
	}
	linkCurrentUserWithPopupOrRedirect(provider, mode) {
		const auth = getAuth();
		if (!auth.currentUser) throw new Error(FirebaseAuthenticationWeb.ERROR_NO_USER_SIGNED_IN);
		if (mode === "redirect") return linkWithRedirect(auth.currentUser, provider);
		else return linkWithPopup(auth.currentUser, provider);
	}
	linkCurrentUserWithCredential(auth, credential) {
		if (!auth.currentUser) throw new Error(FirebaseAuthenticationWeb.ERROR_NO_USER_SIGNED_IN);
		return linkWithCredential(auth.currentUser, credential);
	}
	requestAppTrackingTransparencyPermission() {
		throw this.unimplemented("Not implemented on web.");
	}
	checkAppTrackingTransparencyPermission() {
		throw this.unimplemented("Not implemented on web.");
	}
	createSignInResult(userCredential, authCredential) {
		return {
			user: this.createUserResult((userCredential === null || userCredential === void 0 ? void 0 : userCredential.user) || null),
			credential: this.createCredentialResult(authCredential),
			additionalUserInfo: this.createAdditionalUserInfoResult(userCredential)
		};
	}
	createCredentialResult(credential) {
		if (!credential) return null;
		const result = { providerId: credential.providerId };
		if (credential instanceof OAuthCredential) {
			result.accessToken = credential.accessToken;
			result.idToken = credential.idToken;
			result.secret = credential.secret;
		}
		return result;
	}
	createUserResult(user) {
		if (!user) return null;
		return {
			displayName: user.displayName,
			email: user.email,
			emailVerified: user.emailVerified,
			isAnonymous: user.isAnonymous,
			metadata: this.createUserMetadataResult(user.metadata),
			phoneNumber: user.phoneNumber,
			photoUrl: user.photoURL,
			providerData: this.createUserProviderDataResult(user.providerData),
			providerId: user.providerId,
			tenantId: user.tenantId,
			uid: user.uid
		};
	}
	createUserMetadataResult(metadata) {
		const result = {};
		if (metadata.creationTime) result.creationTime = Date.parse(metadata.creationTime);
		if (metadata.lastSignInTime) result.lastSignInTime = Date.parse(metadata.lastSignInTime);
		return result;
	}
	createUserProviderDataResult(providerData) {
		return providerData.map((data) => ({
			displayName: data.displayName,
			email: data.email,
			phoneNumber: data.phoneNumber,
			photoUrl: data.photoURL,
			providerId: data.providerId,
			uid: data.uid
		}));
	}
	createAdditionalUserInfoResult(credential) {
		if (!credential) return null;
		const additionalUserInfo = getAdditionalUserInfo(credential);
		if (!additionalUserInfo) return null;
		const { isNewUser, profile, providerId, username } = additionalUserInfo;
		const result = { isNewUser };
		if (providerId !== null) result.providerId = providerId;
		if (profile !== null) result.profile = profile;
		if (username !== null && username !== void 0) result.username = username;
		return result;
	}
	async getAuthInstance(appName) {
		const auth = getAuth(getApp(appName));
		if (appName) await auth.authStateReady();
		return auth;
	}
	getErrorCode(error) {
		if (error instanceof Object && "code" in error && typeof error["code"] === "string") return error["code"];
	}
	getErrorMessage(error) {
		if (error instanceof Object && "message" in error && typeof error["message"] === "string") return error["message"];
		return JSON.stringify(error);
	}
};
FirebaseAuthenticationWeb.AUTH_STATE_CHANGE_EVENT = "authStateChange";
FirebaseAuthenticationWeb.ID_TOKEN_CHANGE_EVENT = "idTokenChange";
FirebaseAuthenticationWeb.PHONE_CODE_SENT_EVENT = "phoneCodeSent";
FirebaseAuthenticationWeb.PHONE_VERIFICATION_FAILED_EVENT = "phoneVerificationFailed";
FirebaseAuthenticationWeb.ERROR_NO_USER_SIGNED_IN = "No user is signed in.";
FirebaseAuthenticationWeb.ERROR_PHONE_NUMBER_MISSING = "phoneNumber must be provided.";
FirebaseAuthenticationWeb.ERROR_RECAPTCHA_VERIFIER_MISSING = "recaptchaVerifier must be provided and must be an instance of RecaptchaVerifier.";
FirebaseAuthenticationWeb.ERROR_VERIFICATION_CODE_MISSING = "verificationCode must be provided.";
FirebaseAuthenticationWeb.ERROR_VERIFICATION_ID_MISSING = "verificationId must be provided.";
export { FirebaseAuthenticationWeb };
