// What the pages ask their host for. On an ordinary website that is only saving a file; marks and presets stay in this browser.
window.claude = {
  use: async name => name !== "downloads" ? null : {
    async save({ filename, data }) {
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(data), download: filename });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      return { status: "saved" };
    }
  }
};
