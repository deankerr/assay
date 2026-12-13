import * as ProjectActions from "@module-viewer/project-actions/ProjectActions";
import * as ServiceControl from "@module-viewer/service-control/ServiceControl";

// The actions of the service that served the page. It requires only an
// `HttpClient`, which the entry module provides.
export const serviceActions = ProjectActions.Client.layerHttp("");

// What the same service answers about itself.
export const serviceControl = ServiceControl.Client.layerHttp("");
