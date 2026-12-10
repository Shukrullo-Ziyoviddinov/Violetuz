import React from 'react';
import './GroupChatRadio.css';

const GroupChatRadio = ({ on = false }) => (
  <span className={`group-chat-radio${on ? ' is-on' : ''}`} aria-hidden="true" />
);

export default GroupChatRadio;
