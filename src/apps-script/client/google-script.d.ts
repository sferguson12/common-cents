interface GoogleScriptRunner {
  withSuccessHandler<T>(handler: (result: T) => void): this;
  withFailureHandler(handler: (error: Error) => void): this;
}

interface GoogleScriptHost {
  close(): void;
}

declare const google: {
  script: {
    host: GoogleScriptHost;
    run: GoogleScriptRunner;
  };
};
