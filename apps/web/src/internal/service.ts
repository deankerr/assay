import * as ProjectActions from "@module-viewer/project-actions/ProjectActions";

// The actions of the service that served the page. It requires only an
// `HttpClient`, which the entry module provides.
export const serviceActions = ProjectActions.Client.layerHttp("");
