ARG OPENWA_BASE
FROM ${OPENWA_BASE}
ENV PUPPETEER_SKIP_DOWNLOAD=true
WORKDIR /home/owauser/easy-api
RUN npm install --registry=https://registry.npmjs.org --no-audit --no-fund --save-exact @open-wa/wa-automate@5.15.2
ENTRYPOINT ["env", "-u", "WA_POPUP", "-u", "WA_CLI_CONFIG", "node", "/home/owauser/easy-api/node_modules/@open-wa/wa-automate/dist/cli.cjs"]
CMD ["--use-chrome"]
