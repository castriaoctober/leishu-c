import React, { useState } from "react";
import "./TitleNode.css";


const TitleNode = ({ node, setSelectedTitleId }) => {
  const [expanded, setExpanded] = useState(false);

  const handleClick = () => {
    if (node.children.length > 0) {
      setExpanded(!expanded);
    } else {
      setSelectedTitleId(node.title_id);
    }
  };

  return (
    <li className="title-node-item">
      <div
        className={`title-node-content ${
          node.children.length > 0 ? "has-children" : ""
        }`}
        onClick={handleClick}
      >
        {node.children.length > 0 && (
          <span className="title-node-toggle">{expanded ? "▼" : "▶"}</span>
        )}
        <span className="title-node-name">{node.title_name}</span>
      </div>

      {expanded && node.children.length > 0 && (
        <ul className="title-node-children">
          {node.children.map((child) => (
            <TitleNode
              key={child.title_id}
              node={child}
              setSelectedTitleId={setSelectedTitleId}
            />
          ))}
        </ul>
      )}
    </li>
  );
};

export default TitleNode;
