const getDiagramArticle = (() => {
  const cs = "Science & Engineering/Natural Science & Engineering and Technology/Applied Science/🖥️ Information Science & Computer Science and Engineering";
  const core = cs + "/🔑 CS Core";
  const languages = core + "/👩‍💻 Computer Languages & Programming Methodology/🧞‍♂️ Programming Language Processing & Program Execution";
  const web = cs + "/Software Engineering/☝️ Application Software Engineering/🕸️ The Internet Development (and Web Development)";
  const philosophy = "Universe, Self-Awareness, and Intelligence.md";

  const articles = {
    universe_outline: [philosophy, "my-cognitive-model-of-the-universe"],
    Human_and_knowledge: [philosophy, "信息的组织知识-"],
    CS_and_Intelligence: [philosophy, "信息运动的自动化计算机智能狭义的智能"],
    computer_architecture_and_computer_science: [
      core + "/👷🏾‍♂️ Computer (Host) System/Computer Architecture/Computer Architecture.md", "general-computer-architecture-hierarchy"
    ],
    web_and_Internet_arch: [
      web + "/Internet (Web) Application Systems - Architecture & Patterns/Internet (Web) Application Systems - Architecture & Patterns.md", "web-application-systems-architecture"
    ],
    Language_and_Programming_Language_Processing: [
      languages + "/Programming Language Processing & Program Execution.md", "phases-in-programming-language-processing"
    ],
    application_execution_and_computer_data_flow: [
      languages + "/🤡 Program Execution (Runtime)/Program Execution (Runtime).md", "intro"
    ],
    "AI-Layer": [cs + "/🧠 Computing Methodologies/👽 Artificial Intelligence/Artificial Intelligence.md", "what-is-artificial-intelligence"],
    computing: [cs + "/🗺 CS Overview/💋 Intro to Computer Science/Intro to Computer Science.md", "a-deeper-thinking-of-computation"],
    risk_management_and_software_security: [cs + "/CyberSecurity/⛈️ Risk Management (In Cyberspace)/Risk Management (In Cyberspace).md", "intro"]
  };

  return (src) => {
    const filename = new URL(src, document.baseURI).pathname.split("/").pop();
    const article = articles[filename.replace(/(?:-night)?(?:\.excalidraw)?\.svg$/, "")];
    if (!article) return null;
    const [path, section] = article;
    return {
      title: path.split("/").pop().slice(0, -3),
      href: "https://github.com/Miro0o/miniWorldModel/blob/main/" + path.split("/").map(encodeURIComponent).join("/") + "#" + encodeURIComponent(section)
    };
  };
})();

function setDiagramSource(caption, src) {
  const article = getDiagramArticle(src);
  caption.hidden = !article;
  if (!article) {
    caption.replaceChildren();
    return;
  }
  let link = caption.querySelector(".diagram-source");
  if (!link) {
    link = document.createElement("a");
    link.className = "diagram-source";
    link.target = "_blank";
    link.rel = "noopener";
    const mark = document.createElement("img");
    mark.src = "assets/images/github-mark.svg";
    mark.alt = "";
    mark.width = 14;
    mark.height = 14;
    const repository = document.createElement("span");
    repository.className = "diagram-repository";
    repository.append(mark, "miniWorldModel");
    const title = document.createElement("span");
    title.className = "diagram-source-title";
    link.append(repository, " · ", title);
    caption.append(link);
  }
  link.href = article.href;
  link.querySelector(".diagram-source-title").textContent = article.title;
  link.setAttribute("aria-label", `miniWorldModel · ${article.title} on GitHub`);
}
